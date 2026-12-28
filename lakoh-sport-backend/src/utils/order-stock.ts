// Pengurusan STOK semasa pesanan: tolak stok bila pesanan dibuat, pulangkan bila dibatalkan.
import { Prisma, OrderStatus } from "../generated/prisma/client";
import { canUpdateOrderStatus } from "./order-status";

// color: the product colour (null / "" = a product without colours).
/**
 * StockLine: satu baris barang dalam pesanan untuk tujuan stok.
 *   productId: id produk (null untuk jersi custom, kerana ia dibuat ikut tempahan, tiada stok).
 *   color: warna produk ("" atau null jika produk tiada pilihan warna).
 *   size: saiz, contoh "M".
 *   quantity: berapa unit.
 */
type StockLine = { productId: number | null; color?: string | null; size: string; quantity: number };

/** Combine lines for the same product, colour and size so each variant is updated once. */
// Gabungkan baris yang sama (produk + warna + saiz) supaya setiap varian dikemas kini sekali.
/**
 * FUNGSI: groupLines
 * APA: Gabungkan baris yang sama (produk + warna + saiz) menjadi satu, dengan kuantiti dijumlahkan.
 * CONTOH: dua baris "Jersey RD06 saiz M x1" menjadi satu baris "RD06 M x2".
 * INPUT: lines = senarai StockLine daripada pesanan.
 * OUTPUT: senarai baru tanpa pendua, dan tanpa jersi custom (productId null dilangkau).
 * KENAPA: supaya setiap varian stok dikemas kini SEKALI sahaja dengan jumlah penuh,
 *   dan semakan "stok cukup?" adalah tepat untuk jumlah keseluruhan.
 * CARA: guna Map dengan kunci "productId:warna:saiz".
 * SUSUNAN: hasil sentiasa disusun ikut produk, warna, saiz. Jadi dua pesanan serentak dengan barang yang sama
 *   mengunci stok dalam urutan yang sama, dan tidak saling menunggu (deadlock) walaupun susunan troli berbeza.
 */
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
  return [...grouped.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, line]) => line);
}

// Tolak stok. Jika stok tidak cukup, batalkan dengan ralat OUT_OF_STOCK (tiada overselling).
/** Take stock for product lines. Throws OUT_OF_STOCK if any size cannot cover the quantity. */
/**
 * FUNGSI: reserveStock (tolak stok)
 * APA: Kurangkan stok setiap produk dalam pesanan. Dipanggil semasa pesanan dibuat.
 * INPUT:
 *   - tx: transaksi pangkalan data yang sedang berjalan (pesanan disimpan dalam transaksi yang sama).
 *   - lines: barang-barang dalam pesanan.
 * OUTPUT: tiada. Jika mana-mana saiz tidak cukup stok, ia membaling ralat "OUT_OF_STOCK".
 * CARA (penting untuk panel):
 *   updateMany dengan syarat "stock >= kuantiti" dan "decrement kuantiti" dijalankan sebagai
 *   SATU arahan SQL. Pangkalan data menyemak dan menolak serentak (atomic), jadi dua pelanggan
 *   yang membeli unit terakhir pada saat yang sama tidak boleh kedua-duanya berjaya.
 *   result.count === 0 bermakna syarat gagal (stok tidak cukup).
 * KESAN RALAT: kerana ia dalam transaksi, ralat membatalkan SELURUH pesanan, termasuk stok
 *   yang sudah ditolak untuk barang lain. Tiada separuh pesanan tersimpan. Ini mengelak overselling.
 */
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
/**
 * FUNGSI: restoreStock (pulangkan stok)
 * APA: Tambah semula stok, contohnya bila pesanan dibatalkan sebelum dihantar.
 * INPUT: tx (transaksi) dan lines (barang dalam pesanan).
 * OUTPUT: tiada.
 * CARA: updateMany dengan "increment kuantiti" untuk setiap varian (selepas digabung oleh groupLines).
 */
export async function restoreStock(tx: Prisma.TransactionClient, lines: StockLine[]) {
  for (const line of groupLines(lines)) {
    await tx.productVariant.updateMany({
      where: { productId: line.productId, color: line.color, size: line.size },
      data: { stock: { increment: line.quantity } },
    });
  }
}

/**
 * ChangeStatusResult: jawapan daripada changeOrderStatus. Sama ada satu ralat
 * (NOT_FOUND, INVALID_STATUS, ALREADY_SHIPPED) atau pesanan yang sudah dikemas kini
 * bersama senarai sesi bayaran Stripe yang perlu ditutup.
 */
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
/**
 * FUNGSI: changeOrderStatus
 * APA: Tukar status pesanan (contoh CONFIRMED -> PROCESSING, atau -> CANCELLED) dengan selamat.
 * INPUT:
 *   - tx: transaksi pangkalan data.
 *   - orderId: pesanan yang hendak ditukar.
 *   - status: status baru.
 *   - customerId (pilihan): jika diberi, hanya pesanan milik pelanggan ini boleh ditukar
 *     (digunakan bila pelanggan sendiri membatalkan pesanannya).
 * OUTPUT: ChangeStatusResult (lihat di atas).
 * LANGKAH:
 *   1. "SELECT ... FOR UPDATE" mengunci baris pesanan, supaya dua perubahan serentak
 *      tidak boleh kedua-duanya lulus semakan.
 *   2. Cari pesanan (dan barangnya). Tiada -> NOT_FOUND.
 *   3. canUpdateOrderStatus() semak peralihan dibenarkan (contoh COMPLETED tidak boleh kembali ke PENDING,
 *      dan staf tidak boleh menetapkan COMPLETED terus).
 *   4. Pesanan yang sudah dihantar tidak boleh dibatalkan -> ALREADY_SHIPPED.
 *   5. Simpan status baru.
 *   6. Simpan sejarah status (OrderStatusHistory) untuk jejak audit.
 *   7. Jika CANCELLED: pulangkan stok, tandakan bayaran yang belum dibayar sebagai FAILED,
 *      dan kumpul id sesi Stripe supaya pautan bayaran lama ditutup selepas transaksi selesai.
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

  const order = await tx.order.update({ where: { id: orderId }, data: { status } });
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
