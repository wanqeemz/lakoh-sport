// Peraturan JERSI CUSTOM (reka sendiri dalam 3D designer): harga ikut kuantiti,
// bahagian jersi, fon, gaya kolar/lengan dan saiz.
import { Prisma } from "../generated/prisma/client";

/**
 * Customer-designed jerseys: shared rules for pricing, placement zones and sizes.
 * Keep in sync with lakoh-sport-frontend/lib/custom-jersey.ts (frontend shows the same numbers,
 * but the server's calculation is the one that is charged).
 */

// Price per jersey, based on the TOTAL number of custom jerseys in one order.
// Tiers are checked top to bottom; the first one whose minimum is met applies.
// Harga seunit berdasarkan JUMLAH jersi dalam satu pesanan (lebih banyak = lebih murah).
export const CUSTOM_JERSEY_PRICE_TIERS = [
  { minQuantity: 50, unitPrice: "15.00" },
  { minQuantity: 20, unitPrice: "16.00" },
  { minQuantity: 10, unitPrice: "18.00" },
  { minQuantity: 1, unitPrice: "20.00" },
] as const;

export const CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER = 500;

// Cari harga seunit mengikut jadual harga di atas.
export function customJerseyUnitPrice(totalQuantity: number): Prisma.Decimal {
  const tier =
    CUSTOM_JERSEY_PRICE_TIERS.find((t) => totalQuantity >= t.minQuantity) ??
    CUSTOM_JERSEY_PRICE_TIERS[CUSTOM_JERSEY_PRICE_TIERS.length - 1]!;
  return new Prisma.Decimal(tier.unitPrice);
}

// Bahagian corak jersi (depan, belakang, lengan ...) yang boleh direka pelanggan.
/**
 * Design format v2: the customer works on a flat template of the jersey's sewn
 * pattern pieces. Keep in sync with lakoh-sport-frontend/lib/jersey-design.ts.
 */
export const JERSEY_PIECES = [
  "FRONT",
  "BACK",
  "SLEEVE_LEFT",
  "SLEEVE_RIGHT",
  "SIDE_LEFT",
  "SIDE_RIGHT",
  "COLLAR",
  "PLACKET",
  "CUFF_LEFT",
  "CUFF_RIGHT",
  "WAIST",
] as const;
export type JerseyPiece = (typeof JERSEY_PIECES)[number];

/** Lettering fonts the customer can choose for names and numbers. */
export const LETTERING_FONTS = [
  "VARSITY",
  "BEBAS",
  "ANTON",
  "RUSSO",
  "BLACK_OPS",
  "TEKO",
  "ARIAL_BLACK",
] as const;

/**
 * Jersey styles. Each collar type is its own 3D model with its own pattern
 * pieces; only the round neck comes sleeveless (sleeves cut at the shoulder).
 */
export const COLLAR_STYLES = ["ROUND", "RETRO", "BUTTON"] as const;
export type CollarStyle = (typeof COLLAR_STYLES)[number];
export const SLEEVE_STYLES = ["SHORT", "SLEEVELESS"] as const;
export const STYLE_PIECES: Record<CollarStyle, readonly JerseyPiece[]> = {
  ROUND: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "SIDE_LEFT", "SIDE_RIGHT", "COLLAR"],
  BUTTON: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "COLLAR", "PLACKET"],
  RETRO: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "COLLAR", "CUFF_LEFT", "CUFF_RIGHT", "WAIST"],
};

/** Design format: v3 = every style has its own pattern (v2 designs stay readable in old orders). */
export const DESIGN_VERSION = 3;

export const MAX_DESIGN_LAYERS = 30;

// Children's sizes by age, then adult sizes (same price).
export const JERSEY_SIZES = ["4Y", "6Y", "8Y", "10Y", "12Y", "14Y", "XS", "S", "M", "L", "XL", "XXL"] as const;

/** Short size summary for the order item's `size` column, e.g. "M×3, L×2". */
// Ringkasan saiz untuk disimpan dalam pesanan, contoh "M×3, L×2".
export function summarizeSizes(sizes: string[]): string {
  const counts = new Map<string, number>();
  for (const size of sizes) counts.set(size, (counts.get(size) ?? 0) + 1);
  return JERSEY_SIZES.filter((size) => counts.has(size))
    .map((size) => `${size}×${counts.get(size)}`)
    .join(", ")
    .slice(0, 190);
}
