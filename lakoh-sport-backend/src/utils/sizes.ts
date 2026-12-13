// SAIZ PRODUK: saiz dewasa (XS-XXL), saiz kanak-kanak (4Y-14Y) dan saiz tambahan dari Office.
import prisma from "../config/prisma";

/**
 * Product sizes. The built-in adult (XS–XXL) and kids (4Y–14Y) sizes are always
 * there; the office can add more (e.g. 3XL, 4XL, 2Y, 16Y) in Office › Settings.
 * Kids sizes are ages written as <number>Y. "FREE" = one size fits all.
 *
 * Order everywhere: adult small → big (… XL, XXL/2XL, 3XL, 4XL …), then kids
 * by age, then free size.
 */

export const ADULT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const KIDS_SIZES = ["4Y", "6Y", "8Y", "10Y", "12Y", "14Y"] as const;
export const BUILT_IN_SIZES: readonly string[] = [...ADULT_SIZES, ...KIDS_SIZES];

/** A size code as stored: 1–5 capital letters / digits (e.g. M, 3XL, 16Y, FREE). */
export const SIZE_CODE = /^[A-Z0-9]{1,5}$/;

export const isKidsSize = (size: string) => /^\d{1,2}Y$/.test(size);

const ADULT_RANK: Record<string, number> = { XXS: 5, XS: 10, S: 20, M: 30, L: 40, XL: 50, XXL: 60, XXXL: 70 };

/** Sort key: adult sizes small → big, then kids by age, then free size, unknown ones last (A–Z). */
// Kunci susunan: dewasa kecil -> besar, kemudian kanak-kanak ikut umur.
export function sizeRank(size: string): number {
  if (size === "FREE") return 100000;
  const kids = /^(\d{1,2})Y$/.exec(size);
  if (kids) return 10000 + Number(kids[1]);
  if (ADULT_RANK[size] !== undefined) return ADULT_RANK[size]!;
  const plus = /^(\d)XL$/.exec(size); // 2XL = XXL, 3XL, 4XL …
  if (plus) return 40 + Number(plus[1]) * 10;
  return 5000;
}

export const sortSizes = (sizes: string[]) => [...new Set(sizes)].sort((a, b) => sizeRank(a) - sizeRank(b) || a.localeCompare(b));

let cache: { at: number; sizes: string[] } | null = null;

/** Every size the shop sells (built-in + added by the office), in shop order. FREE not included. */
// Senarai semua saiz yang dijual (disimpan sementara dalam cache).
export async function listSizes(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.sizes;
  const custom = await prisma.productSize.findMany({ select: { code: true } });
  const sizes = sortSizes([...BUILT_IN_SIZES, ...custom.map((row) => row.code)]);
  cache = { at: Date.now(), sizes };
  return sizes;
}

export const clearSizeCache = () => {
  cache = null;
};

/** Sizes in the list that the shop doesn't sell (FREE is always allowed). */
// Cari saiz dalam senarai yang tidak dijual oleh kedai.
export async function unknownSizes(sizes: string[]) {
  const known = new Set([...(await listSizes()), "FREE"]);
  return [...new Set(sizes)].filter((size) => !known.has(size));
}
