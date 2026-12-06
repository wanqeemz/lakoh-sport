// Pengurusan STOK semasa pesanan: tolak stok bila pesanan dibuat, pulangkan bila dibatalkan.
import { Prisma, OrderStatus } from "../generated/prisma/client";
import { canUpdateOrderStatus } from "./order-status";

// color: the product colour (null / "" = a product without colours).
type StockLine = { productId: number | null; color?: string | null; size: string; quantity: number };

/** Combine lines for the same product, colour and size so each variant is updated once. */
// Gabungkan baris yang sama (produk + warna + saiz) supaya setiap varian dikemas kini sekali.
function groupLines(lines: StockLine[]) {
  const grouped = new Map<string, { productId: number; color: string; size: string; quantity: number }>();
  for (const line of lines) {
    if (line.productId === null) continue; // Custom jerseys are made to order.
    const color = line.color ?? "";
    const key = `${line.productId}:${color}:${line.size}`;
    const current = grouped.get(key);
    if (current) current.quantity += line.quantity;
    else grouped.set(key, { productId: line.productId, color, size: line.size, quantity: line.quantity });
  }
  return [...grouped.values()];
}

// Tolak stok. Jika stok tidak cukup, batalkan dengan ralat OUT_OF_STOCK (tiada overselling).
/** Take stock for product lines. Throws OUT_OF_STOCK if any size cannot cover the quantity. */
export async function reserveStock(tx: Prisma.TransactionClient, lines: StockLine[]) {
  for (const line of groupLines(lines)) {
    // The conditional update is atomic, so two concurrent orders cannot oversell.
    const result = await tx.productVariant.updateMany({
      where: { productId: line.productId, color: line.color, size: line.size, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity } },
    });
    if (result.count === 0) throw new Error("OUT_OF_STOCK");
  }
}

// Pulangkan stok, contohnya apabila pesanan dibatalkan.
/** Return stock for product lines, e.g. when an order is cancelled. */
export async function restoreStock(tx: Prisma.TransactionClient, lines: StockLine[]) {
  for (const line of groupLines(lines)) {
    await tx.productVariant.updateMany({
      where: { productId: line.productId, color: line.color, size: line.size },
      data: { stock: { increment: line.quantity } },
    });
  }
}

export type ChangeStatusResult =
  | { error: "NOT_FOUND" }
  | { error: "INVALID_STATUS"; currentStatus: OrderStatus }
  // The parcel has left (or arrived): it can't be cancelled, and its stock is gone.
  | { error: "ALREADY_SHIPPED" }
  // cancelledBills: Stripe payment pages (session ids) to close once the transaction has committed.
  | { order: Prisma.OrderGetPayload<{}>; cancelledBills: string[] };

// Tukar status pesanan dalam satu transaksi: semak peralihan, simpan sejarah,
// dan jika dibatalkan - pulangkan stok serta tutup pautan bayaran yang belum dibayar.
/**
 * Move an order to a new status inside a transaction: checks the allowed
 * transition, records history, and on cancellation returns stock and retires
 * every unpaid bill (so an old payment link can no longer pay a cancelled order).
 * Pass customerId to restrict the change to that customer's own order.
 */
export async function changeOrderStatus(
  tx: Prisma.TransactionClient,
  orderId: number,
  status: OrderStatus,
  customerId?: number
): Promise<ChangeStatusResult> {
  // Lock the row so two status changes cannot both pass the transition check.
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;

  const existing = await tx.order.findFirst({
    where: { id: orderId, ...(customerId !== undefined ? { customerId } : {}) },
    include: { items: { select: { productId: true, color: true, size: true, quantity: true } } },
  });

  if (!existing) return { error: "NOT_FOUND" };

  if (!canUpdateOrderStatus(existing.status, status)) {
    return { error: "INVALID_STATUS", currentStatus: existing.status };
  }

  if (status === OrderStatus.CANCELLED && existing.shippingStatus !== "NOT_SHIPPED") {
    return { error: "ALREADY_SHIPPED" };
  }

  const now = new Date();
  const order = await tx.order.update({
    where: { id: orderId },
    data:
      status === OrderStatus.COMPLETED
        ? { status, shippingStatus: "DELIVERED", readyToShipAt: existing.readyToShipAt ?? now, shippedAt: existing.shippedAt ?? now, deliveredAt: existing.deliveredAt ?? now }
        : { status },
  });
  await tx.orderStatusHistory.create({ data: { orderId, status } });

  let cancelledBills: string[] = [];
  if (status === OrderStatus.CANCELLED) {
    await restoreStock(tx, existing.items);
    const open = await tx.payment.findMany({ where: { orderId, status: "UNPAID" }, select: { stripeSessionId: true } });
    await tx.payment.updateMany({ where: { orderId, status: "UNPAID" }, data: { status: "FAILED" } });
    cancelledBills = open.flatMap((payment) => (payment.stripeSessionId ? [payment.stripeSessionId] : []));
  }

  return { order, cancelledBills };
}
