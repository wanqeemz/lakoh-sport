import { PRODUCT_SIZES, sizeLabel } from "@/lib/api/products";

/** Team (bulk) orders of shop jerseys: one jersey per player. */
export const TEAM_ORDER_MAX_PLAYERS = 100;
export const TEAM_NAME_MAX = 15;

/** "M×3, L×2" in the usual size order. */
export function teamSizeSummary(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return PRODUCT_SIZES.filter((size) => counts.has(size))
    .map((size) => `${sizeLabel(size)}×${counts.get(size)}`)
    .join(", ");
}

/** How many jerseys of each size the players need. */
export function sizeCounts(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return counts;
}
