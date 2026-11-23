import { Prisma, type ProductCategory, type ShippingSettings } from "../generated/prisma/client";

/**
 * Delivery charge, worked out like a courier rate card: a price for the first
 * kilogram and a price for every extra (started) kilogram, by zone.
 * The frontend has the same formula (lib/shipping.ts) to show the fee at checkout;
 * the server's figure is the one that is charged.
 */

export type ShippingZone = "WEST" | "EAST";

export const ZONE_LABELS: Record<ShippingZone, string> = {
  WEST: "Peninsular Malaysia",
  EAST: "Sabah, Sarawak & Labuan",
};

/** Sabah, Sarawak and Labuan are East Malaysia; everything else is Peninsular. */
export function zoneOf(state: string): ShippingZone {
  return /sabah|sarawak|labuan/i.test(state) ? "EAST" : "WEST";
}

export async function getShippingSettings(tx: Prisma.TransactionClient): Promise<ShippingSettings> {
  return tx.shippingSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

export function categoryGrams(settings: ShippingSettings, category: ProductCategory): number {
  switch (category) {
    case "PANTS":
      return settings.pantsGrams;
    case "SOCKS":
      return settings.socksGrams;
    case "ACCESSORY":
      return settings.accessoryGrams;
    default:
      return settings.jerseyGrams;
  }
}

/** Parcel weight in grams: the items plus packaging. */
export function parcelGrams(settings: ShippingSettings, itemGrams: number): number {
  return itemGrams > 0 ? itemGrams + settings.packagingGrams : 0;
}

export function shippingQuote(
  settings: ShippingSettings,
  input: { state: string; grams: number; subtotal: Prisma.Decimal }
): { zone: ShippingZone; grams: number; fee: Prisma.Decimal; free: boolean } {
  const zone = zoneOf(input.state);
  const grams = Math.max(0, Math.round(input.grams));
  if (settings.freeShippingMin !== null && input.subtotal.gte(settings.freeShippingMin)) {
    return { zone, grams, fee: new Prisma.Decimal(0), free: true };
  }
  if (grams === 0) return { zone, grams, fee: new Prisma.Decimal(0), free: false };
  const kilos = Math.ceil(grams / 1000);
  const first = zone === "EAST" ? settings.eastFirstKg : settings.westFirstKg;
  const extra = zone === "EAST" ? settings.eastExtraKg : settings.westExtraKg;
  return { zone, grams, fee: first.plus(extra.mul(kilos - 1)), free: false };
}
