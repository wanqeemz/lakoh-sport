// PESANAN DITERIMA: tukar Shipped -> Delivered (oleh pelanggan atau automatik selepas 7 hari),
// kemudian jemput pelanggan menulis ulasan.
import prisma from "../config/prisma";
import { notifyAdmins, notifyCustomer } from "./notifications";
import { orderStep } from "../utils/order-progress";

/** Shipped orders the customer hasn't confirmed are marked received after this many days. */
// AUTO_RECEIVE_DAYS: selepas 7 hari dihantar, pesanan dianggap diterima jika pelanggan tidak mengesahkannya.
export const AUTO_RECEIVE_DAYS = 7;

export type ReceivedOutcome =
  | { ok: true; orderNumber: string }
  | { ok: false; status: number; message: string };

/**
 * Shipped → Delivered (order completed), then the customer is invited to review.
 * `by: "customer"` is the "Order received" button (only the order's customer);
 * `by: "auto"` is the scheduler, AUTO_RECEIVE_DAYS after shipping.
 */
/**
 * FUNGSI: markOrderReceived
 * APA: Tandakan pesanan sebagai DITERIMA: status penghantaran DELIVERED dan status pesanan COMPLETED, serta rekod sejarah.
 * INPUT: orderId, dan by = { customerId } (pelanggan menekan butang) atau "auto" (penjadual selepas 7 hari).
 * SYARAT: pesanan mesti sudah DIHANTAR (SHIPPED). Baris pesanan dikunci supaya tiada perubahan serentak.
 * SELEPAS: pelanggan boleh menulis ulasan untuk barang dalam pesanan ini.
 */
export async function markOrderReceived(orderId: number, by: { customerId: number } | "auto"): Promise<ReceivedOutcome> {
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findFirst({ where: by === "auto" ? { id: orderId } : { id: orderId, customerId: by.customerId } });
    if (!order) return { ok: false as const, status: 404, message: "Order not found" };
    const step = orderStep(order);
    if (step === "DELIVERED") return { ok: false as const, status: 409, message: "This order is already marked as received." };
    if (step !== "SHIPPED") return { ok: false as const, status: 400, message: "You can confirm this once the order has been shipped." };
    const now = new Date();
    await tx.orderStatusHistory.create({ data: { orderId, status: "COMPLETED" } });
    await tx.order.update({
      where: { id: orderId },
      data: { status: "COMPLETED", shippingStatus: "DELIVERED", deliveredAt: order.deliveredAt ?? now, shippedAt: order.shippedAt ?? now },
    });
    return { ok: true as const, orderNumber: order.orderNumber, customerId: order.customerId };
  });
  if (!outcome.ok) return outcome;

  const auto = by === "auto";
  void notifyAdmins({
    type: "ORDER_RECEIVED",
    title: `Order ${outcome.orderNumber} ${auto ? "completed automatically" : "received"}`,
    body: auto
      ? `No reply from the customer ${AUTO_RECEIVE_DAYS} days after shipping, so the order is marked as received and completed.`
      : "The customer confirmed the order arrived. It's now completed.",
    link: `/office/orders/${orderId}`,
    dedupeKey: `order-received-${orderId}`,
  });
  void notifyCustomer(
    outcome.customerId,
    {
      type: "ORDER_REVIEW_INVITE",
      title: auto ? `Order ${outcome.orderNumber} is complete` : "How were your items?",
      body: auto
        ? `It's been ${AUTO_RECEIVE_DAYS} days since we shipped order ${outcome.orderNumber}, so we've marked it as received. Got it? Rate what you bought. Something wrong? Chat with us.`
        : `Thanks for confirming order ${outcome.orderNumber}. Rate what you bought to help other players choose.`,
      link: `/orders/${orderId}#reviews`,
      dedupeKey: `order-review-invite-${orderId}`,
    },
    { email: auto }
  );
  return { ok: true, orderNumber: outcome.orderNumber };
}
