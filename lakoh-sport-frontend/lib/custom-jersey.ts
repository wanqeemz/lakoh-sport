// PERATURAN JERSI CUSTOM di frontend: harga ikut kuantiti, saiz, carta ukuran,
// warna asas dan pengiraan troli. (Harga sebenar tetap dikira oleh backend.)
import type { CartItem } from "@/lib/types/cart";

/**
 * Customer-designed jerseys: pricing, placement zones and sizes.
 * Keep in sync with lakoh-sport-backend/src/utils/custom-jersey.ts.
 * The server recalculates the price; these numbers are for display only.
 */

// Price per jersey, based on the TOTAL number of custom jerseys in the cart/order.
// Jadual harga: lebih banyak jersi = harga seunit lebih murah.
export const CUSTOM_JERSEY_PRICE_TIERS = [
  { minQuantity: 50, unitPrice: 15 },
  { minQuantity: 20, unitPrice: 16 },
  { minQuantity: 10, unitPrice: 18 },
  { minQuantity: 1, unitPrice: 20 },
] as const;

export const CUSTOM_JERSEY_MAX_PLAYERS = 500;

// Kira harga seunit berdasarkan jumlah jersi.
export function customJerseyUnitPrice(totalQuantity: number): number {
  const tier =
    CUSTOM_JERSEY_PRICE_TIERS.find((t) => totalQuantity >= t.minQuantity) ??
    CUSTOM_JERSEY_PRICE_TIERS[CUSTOM_JERSEY_PRICE_TIERS.length - 1];
  return tier.unitPrice;
}

/** The next cheaper tier, to encourage bigger orders ("Add 3 more for RM18.00 each"). */
// Tingkat harga seterusnya (untuk memberitahu pelanggan berapa lagi perlu ditambah).
export function nextPriceTier(totalQuantity: number) {
  return [...CUSTOM_JERSEY_PRICE_TIERS]
    .reverse()
    .find((tier) => tier.minQuantity > totalQuantity) ?? null;
}

// Children's sizes by age (4Y = about 4–5 years), then adult sizes.
export const KIDS_JERSEY_SIZES = ["4Y", "6Y", "8Y", "10Y", "12Y", "14Y"] as const;
export const ADULT_JERSEY_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const JERSEY_SIZES = [...KIDS_JERSEY_SIZES, ...ADULT_JERSEY_SIZES] as const;
export type JerseySizeOption = (typeof JERSEY_SIZES)[number];
export const JERSEY_SIZE_GROUPS = [
  { label: "Kids (age)", sizes: KIDS_JERSEY_SIZES },
  { label: "Adult", sizes: ADULT_JERSEY_SIZES },
] as const;

/**
 * Custom jersey size chart: the finished jersey laid flat, in cm.
 *   width    armpit to armpit (chest all round = width x 2)
 *   length   highest point of the shoulder to the hem
 *   shoulder shoulder seam to shoulder seam, across the back
 *   sleeve   short sleeve, shoulder seam to the sleeve end
 * The customer Size Guide shows it, and the production print files grade each
 * part from width and length, so both always agree. Change it here to match
 * the tailor's chart.
 */
export type JerseySizeMeasurements = { width: number; length: number; shoulder: number; sleeve: number };
export const JERSEY_SIZE_CHART: Record<JerseySizeOption, JerseySizeMeasurements> = {
  "4Y": { width: 36, length: 50, shoulder: 30, sleeve: 13 },
  "6Y": { width: 38, length: 54, shoulder: 32, sleeve: 14 },
  "8Y": { width: 41, length: 58, shoulder: 34, sleeve: 15 },
  "10Y": { width: 43, length: 62, shoulder: 36, sleeve: 16 },
  "12Y": { width: 45, length: 65, shoulder: 38, sleeve: 17 },
  "14Y": { width: 47, length: 68, shoulder: 40, sleeve: 18 },
  XS: { width: 47, length: 70, shoulder: 41, sleeve: 19 },
  S: { width: 49, length: 72, shoulder: 43, sleeve: 20 },
  M: { width: 51, length: 74, shoulder: 45, sleeve: 21 },
  L: { width: 54, length: 76, shoulder: 47, sleeve: 22 },
  XL: { width: 57, length: 78, shoulder: 49, sleeve: 23 },
  XXL: { width: 60, length: 80, shoulder: 51, sleeve: 24 },
};

/** Room a jersey needs over the body (cm, all round) for a regular sports fit. */
export const JERSEY_CHEST_EASE_CM = 8;

/** Smallest size whose chest fits a body chest of `chestCm` (all round), or null when even the biggest is too small. */
// Cadangkan saiz berdasarkan ukuran dada.
export function recommendJerseySize(chestCm: number, group: "kids" | "adult"): JerseySizeOption | null {
  const sizes = group === "kids" ? KIDS_JERSEY_SIZES : ADULT_JERSEY_SIZES;
  return sizes.find((size) => JERSEY_SIZE_CHART[size].width * 2 >= chestCm + JERSEY_CHEST_EASE_CM) ?? null;
}

// Order matters: full designs are printed first, logos on top of them.
export const CUSTOM_JERSEY_ZONES = [
  "FRONT_FULL",
  "BACK_FULL",
  "SLEEVES_FULL",
  "CHEST_LEFT",
  "CHEST_RIGHT",
  "FRONT_CENTER",
  "BACK_TOP",
  "SLEEVE_LEFT",
  "SLEEVE_RIGHT",
] as const;

export type CustomJerseyZone = (typeof CUSTOM_JERSEY_ZONES)[number];

export const ZONE_INFO: Record<CustomJerseyZone, { label: string; hint: string; side: "front" | "back" }> = {
  FRONT_FULL: { label: "Full front design", hint: "Fills the whole front panel", side: "front" },
  BACK_FULL: { label: "Full back design", hint: "Fills the whole back panel", side: "back" },
  SLEEVES_FULL: { label: "Full sleeves design", hint: "Same pattern on both sleeves", side: "front" },
  CHEST_LEFT: { label: "Left chest", hint: "Team logo / crest", side: "front" },
  CHEST_RIGHT: { label: "Right chest", hint: "Brand or second logo", side: "front" },
  FRONT_CENTER: { label: "Front sponsor", hint: "Main sponsor logo", side: "front" },
  BACK_TOP: { label: "Back sponsor", hint: "Above the player name", side: "back" },
  SLEEVE_LEFT: { label: "Left sleeve", hint: "Small sponsor or badge", side: "front" },
  SLEEVE_RIGHT: { label: "Right sleeve", hint: "Small sponsor or badge", side: "front" },
};

export const JERSEY_BASE_COLORS = [
  { name: "White", value: "#F5F5F5" },
  { name: "Black", value: "#171717" },
  { name: "Navy", value: "#173B72" },
  { name: "Royal Blue", value: "#2457C5" },
  { name: "Red", value: "#C62828" },
  { name: "Maroon", value: "#6D1B2B" },
  { name: "Green", value: "#16804A" },
  { name: "Yellow", value: "#F2C230" },
  { name: "Orange", value: "#E8702A" },
  { name: "Purple", value: "#5B2C83" },
] as const;

/** Zones that fill a whole panel (shown as one group in the designer). */
export const FULL_DESIGN_ZONES = ["FRONT_FULL", "BACK_FULL", "SLEEVES_FULL"] as const satisfies readonly CustomJerseyZone[];

/** Colour choices for the printed player name and number. null = automatic contrast. */
export const NAME_TEXT_COLORS = [
  { name: "Auto", value: null },
  { name: "White", value: "#FFFFFF" },
  { name: "Black", value: "#111111" },
  { name: "Gold", value: "#D4A72C" },
  { name: "Red", value: "#C62828" },
  { name: "Navy", value: "#173B72" },
] as const;

/** Dark text on light shirts, white text on dark shirts. */
// Pilih warna tulisan (hitam/putih) yang jelas di atas warna jersi.
export function autoTextColor(baseColor: string) {
  const hex = baseColor.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.45 ? "#111111" : "#FFFFFF";
}

/** A customer image placed on one zone of the jersey. */
export type JerseyPlacement = {
  zone: CustomJerseyZone;
  uploadId: number;
  fileUrl: string;
  originalName: string;
  width: number;
  height: number;
  scale: number; // 0.3 – 1.5
  offsetX: number; // -1 – 1
  offsetY: number; // -1 – 1
};

export type JerseyPlayer = {
  name: string;
  number: string;
  size: JerseySizeOption;
};

/** Count every custom jersey in the cart, since the bulk price uses the total. */
// Jumlah jersi custom dalam troli.
export function customJerseyQuantity(items: CartItem[]): number {
  return items.reduce(
    (sum, item) => sum + (item.type === "CUSTOM_JERSEY" ? item.players.length : 0),
    0
  );
}

/** Unit price and line total for any cart item: custom jerseys use the current bulk tier plus their fabric surcharge. */
export function cartLine(item: CartItem, items: CartItem[]) {
  if (item.type === "CUSTOM_JERSEY") {
    const unitPrice = customJerseyUnitPrice(customJerseyQuantity(items)) + (item.fabric?.surcharge ?? 0);
    return { unitPrice, quantity: item.players.length, total: unitPrice * item.players.length };
  }
  if (item.type === "TEAM_ORDER") {
    return { unitPrice: item.price, quantity: item.players.length, total: item.price * item.players.length };
  }
  return { unitPrice: item.price, quantity: item.quantity, total: item.price * item.quantity };
}

// Subtotal troli.
export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + cartLine(item, items).total, 0);
}

/** "M×3, L×2" */
export function summarizeSizes(sizes: string[]): string {
  const counts = new Map<string, number>();
  for (const size of sizes) counts.set(size, (counts.get(size) ?? 0) + 1);
  return JERSEY_SIZES.filter((size) => counts.has(size))
    .map((size) => `${size}×${counts.get(size)}`)
    .join(", ");
}

export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|blob:|data:)/.test(path)) return path;
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000").replace(/\/$/, "");
  return `${base}/${path.replace(/^\//, "")}`;
}
