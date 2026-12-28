// KOD PROMO: kira diskaun, semak syarat (tarikh, had guna, minimum belanja) dan kira penggunaan.
import { Prisma, type PromoCode } from "../generated/prisma/client";

// Tx: pendek untuk 'transaksi Prisma', supaya fungsi di bawah boleh dijalankan di dalam transaksi pesanan.
type Tx = Prisma.TransactionClient;

/** A promo code that can't be used, with the reason to show the customer. */
// Ralat dengan mesej yang boleh ditunjukkan kepada pelanggan.
/**
 * PromoError: jenis ralat khas untuk kod promo. Mesejnya (contoh "This promo code has expired.")
 * selamat ditunjukkan terus kepada pelanggan, berbeza dengan ralat sistem biasa.
 */
export class PromoError extends Error {}

/**
 * normalizePromoCode: buang ruang kosong dan tukar ke huruf besar.
 * Jadi " demo10 " dan "DEMO10" dianggap kod yang sama.
 */
export const normalizePromoCode = (code: string) => code.trim().toUpperCase();

// money: format nombor sebagai wang untuk mesej, contoh 20 -> "RM 20.00".
const money = (value: Prisma.Decimal | number) => `RM ${new Prisma.Decimal(value).toFixed(2)}`;

/** Money off `subtotal` (items only), rounded to sen and never more than the subtotal. */
// Kira diskaun (peratus atau nilai tetap), dibundarkan dan tidak melebihi subtotal.
/**
 * FUNGSI: promoDiscount
 * APA: Kira berapa ringgit diskaun bagi satu kod promo.
 * INPUT:
 *   - promo: jenis (PERCENT = peratus, atau nilai tetap), nilai, dan had diskaun maksimum.
 *   - subtotal: jumlah harga BARANG sahaja (tidak termasuk penghantaran).
 * OUTPUT: diskaun dalam RM (Prisma.Decimal).
 * CARA:
 *   1. Peratus: subtotal x nilai / 100 (contoh 10% daripada RM21 = RM2.10).
 *      Nilai tetap: terus nilai itu (contoh RM5).
 *   2. Jika peratus ada had maksimum (maxDiscount), diskaun tidak boleh melebihinya.
 *   3. Diskaun tidak boleh melebihi subtotal (tiada jumlah negatif).
 *   4. Dibundarkan KE BAWAH ke 2 tempat perpuluhan (sen), supaya kedai tidak terlebih beri diskaun.
 * KENAPA Decimal, bukan number: wang dalam number JavaScript boleh jadi tidak tepat (0.1 + 0.2).
 *   Decimal mengira tepat seperti kalkulator.
 */
export function promoDiscount(promo: Pick<PromoCode, "type" | "value" | "maxDiscount">, subtotal: Prisma.Decimal): Prisma.Decimal {
  let discount =
    promo.type === "PERCENT" ? subtotal.mul(promo.value).div(100) : new Prisma.Decimal(promo.value);
  if (promo.type === "PERCENT" && promo.maxDiscount !== null) discount = Prisma.Decimal.min(discount, promo.maxDiscount);
  discount = Prisma.Decimal.min(discount, subtotal);
  return discount.toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
}

/** Orders that count as a use of a promo: everything except cancelled or refunded ones. */
/**
 * countedUse: syarat carian "pesanan yang dikira sebagai penggunaan promo".
 * Pesanan yang DIBATALKAN atau DIPULANGKAN WANG tidak dikira, jadi penggunaannya dipulangkan.
 * extra: syarat tambahan, contoh { customerId } untuk kira penggunaan seorang pelanggan sahaja.
 */
const countedUse = (promoCodeId: number, extra: Prisma.OrderWhereInput = {}): Prisma.OrderWhereInput => ({
  promoCodeId,
  status: { not: "CANCELLED" },
  paymentStatus: { not: "REFUNDED" },
  ...extra,
});

// Semak kod promo untuk pelanggan ini dan kira diskaunnya.
// Semasa memesan, baris promo dikunci dahulu (lockPromo) supaya dua pesanan tidak boleh mengambil penggunaan terakhir serentak.
/**
 * Checks a promo code for this customer and items subtotal, and works out the
 * discount. When ordering, call lockPromo first in the transaction, so two orders
 * can't both take the last use. Throws PromoError with a customer-facing message.
 */
/**
 * FUNGSI: lockPromo
 * APA: Kunci baris kod promo sehingga transaksi selesai, supaya pesanan lain dengan kod yang sama menunggu.
 * PENTING: mesti menjadi arahan PERTAMA dalam transaksi pesanan. MySQL (REPEATABLE READ) mengambil "gambar" data
 *   pada bacaan pertama; jika kunci diambil selepas itu, kiraan penggunaan sudah lapuk dan had kod boleh dilebihi.
 */
export async function lockPromo(tx: Tx, code: string) {
  await tx.$queryRaw`SELECT id FROM promo_codes WHERE code = ${normalizePromoCode(code)} FOR UPDATE`;
}

/**
 * FUNGSI: redeemPromo
 * APA: Semak sama ada pelanggan BOLEH guna kod ini sekarang, dan kira diskaunnya.
 * INPUT:
 *   - tx: transaksi pangkalan data.
 *   - code: kod yang ditaip pelanggan.
 *   - customerId: siapa yang guna.
 *   - subtotal: jumlah barang.
 * OUTPUT: { promo, discount } jika sah. Jika tidak sah, baling PromoError dengan sebab yang jelas.
 * SEMAKAN, satu demi satu:
 *   1. Kod kosong -> "Enter a promo code."
 *   2. Kod tiada atau dimatikan oleh Office -> tidak sah.
 *   3. Belum mula (startsAt) atau sudah tamat (endsAt).
 *   4. Belanja minimum (minSubtotal) tidak dicapai.
 *   5. Had jumlah penggunaan untuk semua pelanggan (usageLimit) sudah penuh.
 *   6. Had setiap pelanggan (perCustomerLimit) sudah dicapai oleh pelanggan ini.
 *   7. Diskaun yang dikira mesti lebih daripada RM0.
 * KENAPA KUNCI (lockPromo, dipanggil dahulu semasa membuat pesanan): jika kod hanya tinggal 1 penggunaan dan dua pelanggan membuat
 *   pesanan serentak, kunci memastikan seorang menunggu yang lain selesai. Jadi hanya seorang dapat.
 */
export async function redeemPromo(
  tx: Tx,
  { code, customerId, subtotal }: { code: string; customerId: number; subtotal: Prisma.Decimal }
): Promise<{ promo: PromoCode; discount: Prisma.Decimal }> {
  const wanted = normalizePromoCode(code);
  if (!wanted) throw new PromoError("Enter a promo code.");

  const promo = await tx.promoCode.findUnique({ where: { code: wanted } });
  if (!promo || !promo.isActive) throw new PromoError("This promo code isn't valid.");

  const now = new Date();
  if (promo.startsAt && promo.startsAt > now) throw new PromoError("This promo code isn't active yet.");
  if (promo.endsAt && promo.endsAt < now) throw new PromoError("This promo code has expired.");
  if (subtotal.lessThan(promo.minSubtotal)) {
    throw new PromoError(`Spend at least ${money(promo.minSubtotal)} on items to use this code.`);
  }
  if (promo.usageLimit !== null) {
    const used = await tx.order.count({ where: countedUse(promo.id) });
    if (used >= promo.usageLimit) throw new PromoError("This promo code has been fully used.");
  }
  if (promo.perCustomerLimit !== null) {
    const mine = await tx.order.count({ where: countedUse(promo.id, { customerId }) });
    if (mine >= promo.perCustomerLimit) {
      throw new PromoError(promo.perCustomerLimit === 1 ? "You've already used this promo code." : "You've used this promo code the maximum number of times.");
    }
  }

  const discount = promoDiscount(promo, subtotal);
  if (discount.lessThanOrEqualTo(0)) throw new PromoError("This promo code gives no discount on these items.");
  return { promo, discount };
}

// Kira semula diskaun apabila item pesanan berubah (contoh: edit jersi custom).
/**
 * Discount for an order whose items changed after ordering (custom jersey edit).
 * The code was already accepted, so only the amount is worked out again; if the
 * promo was deleted since, the old discount is kept (but never above the items).
 */
/**
 * FUNGSI: reapplyPromo
 * APA: Kira semula diskaun untuk pesanan yang barangnya berubah selepas dibuat
 *   (contoh pelanggan menukar bilangan jersi custom sebelum membayar).
 * INPUT: tx, order (promo yang sudah dipakai dan diskaun lama), subtotal baru.
 * OUTPUT: diskaun baru (RM).
 * PERATURAN:
 *   - Tiada promo pada pesanan -> diskaun 0.
 *   - Promo sudah dipadam oleh Office -> kekalkan diskaun lama, tetapi tidak melebihi subtotal baru.
 *   - Subtotal baru di bawah belanja minimum -> diskaun 0.
 *   - Selain itu, kira semula dengan promoDiscount.
 * KENAPA tidak semak semula tarikh/had: kod itu sudah diterima semasa pesanan dibuat.
 */
export async function reapplyPromo(
  tx: Tx,
  order: { promoCodeId: number | null; discount: Prisma.Decimal },
  subtotal: Prisma.Decimal
): Promise<Prisma.Decimal> {
  if (order.discount.isZero() && order.promoCodeId === null) return new Prisma.Decimal(0);
  const promo = order.promoCodeId ? await tx.promoCode.findUnique({ where: { id: order.promoCodeId } }) : null;
  if (!promo) return Prisma.Decimal.min(order.discount, subtotal);
  if (subtotal.lessThan(promo.minSubtotal)) return new Prisma.Decimal(0);
  return promoDiscount(promo, subtotal);
}

// Bilangan kali setiap promo telah digunakan (tidak termasuk pesanan batal/refund).
/** Uses so far (orders that aren't cancelled or refunded), per promo id. */
/**
 * FUNGSI: promoUsage
 * APA: Kira berapa kali setiap kod promo telah digunakan (untuk dipaparkan di Office > Promo Codes).
 * INPUT: db (sambungan pangkalan data), promoIds (senarai id promo).
 * OUTPUT: Map { idPromo -> bilangan penggunaan }.
 * CARA: groupBy mengumpul pesanan mengikut promoCodeId dan mengira bilangannya dalam SATU query,
 *   tidak termasuk pesanan batal atau refund.
 */
export async function promoUsage(db: Pick<Tx, "order">, promoIds: number[]) {
  if (!promoIds.length) return new Map<number, number>();
  const rows = await db.order.groupBy({
    by: ["promoCodeId"],
    where: { promoCodeId: { in: promoIds }, status: { not: "CANCELLED" }, paymentStatus: { not: "REFUNDED" } },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.promoCodeId as number, row._count._all]));
}
