// KOD PROMO: kira diskaun, semak syarat (tarikh, had guna, minimum belanja) dan kira penggunaan.
import { Prisma, type PromoCode } from "../generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** A promo code that can't be used, with the reason to show the customer. */
// Ralat dengan mesej yang boleh ditunjukkan kepada pelanggan.
export class PromoError extends Error {}

export const normalizePromoCode = (code: string) => code.trim().toUpperCase();

const money = (value: Prisma.Decimal | number) => `RM ${new Prisma.Decimal(value).toFixed(2)}`;

/** Money off `subtotal` (items only), rounded to sen and never more than the subtotal. */
// Kira diskaun (peratus atau nilai tetap), dibundarkan dan tidak melebihi subtotal.
export function promoDiscount(promo: Pick<PromoCode, "type" | "value" | "maxDiscount">, subtotal: Prisma.Decimal): Prisma.Decimal {
  let discount =
    promo.type === "PERCENT" ? subtotal.mul(promo.value).div(100) : new Prisma.Decimal(promo.value);
  if (promo.type === "PERCENT" && promo.maxDiscount !== null) discount = Prisma.Decimal.min(discount, promo.maxDiscount);
  discount = Prisma.Decimal.min(discount, subtotal);
  return discount.toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
}

/** Orders that count as a use of a promo: everything except cancelled or refunded ones. */
const countedUse = (promoCodeId: number, extra: Prisma.OrderWhereInput = {}): Prisma.OrderWhereInput => ({
  promoCodeId,
  status: { not: "CANCELLED" },
  paymentStatus: { not: "REFUNDED" },
  ...extra,
});

// Semak kod promo untuk pelanggan ini dan kira diskaunnya.
// Baris promo dikunci supaya dua pesanan tidak boleh mengambil penggunaan terakhir serentak.
/**
 * Checks a promo code for this customer and items subtotal, and works out the
 * discount. Inside a transaction the promo row is locked, so two orders can't
 * both take the last use. Throws PromoError with a customer-facing message.
 */
export async function redeemPromo(
  tx: Tx,
  { code, customerId, subtotal, lock }: { code: string; customerId: number; subtotal: Prisma.Decimal; lock: boolean }
): Promise<{ promo: PromoCode; discount: Prisma.Decimal }> {
  const wanted = normalizePromoCode(code);
  if (!wanted) throw new PromoError("Enter a promo code.");
  if (lock) await tx.$queryRaw`SELECT id FROM promo_codes WHERE code = ${wanted} FOR UPDATE`;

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
export async function promoUsage(db: Pick<Tx, "order">, promoIds: number[]) {
  if (!promoIds.length) return new Map<number, number>();
  const rows = await db.order.groupBy({
    by: ["promoCodeId"],
    where: { promoCodeId: { in: promoIds }, status: { not: "CANCELLED" }, paymentStatus: { not: "REFUNDED" } },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.promoCodeId as number, row._count._all]));
}
