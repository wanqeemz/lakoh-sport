// PESANAN PASUKAN (jersi kedai): had pemain, ringkasan saiz dan fail logo/penaja.
import { compareSizes, sizeName } from "@/lib/api/products";

/** Team (bulk) orders of shop jerseys: one jersey per player. */
export const TEAM_ORDER_MAX_PLAYERS = 100;
export const TEAM_NAME_MAX = 15;

/** "M×3, L×2" in the usual size order. */
export function teamSizeSummary(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return [...counts.keys()].sort(compareSizes)
    .map((size) => `${sizeName(size)}×${counts.get(size)}`)
    .join(", ");
}

/** How many jerseys of each size the players need. */
export function sizeCounts(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return counts;
}

// --- Team order artwork (all optional). Keep in step with the backend utils/team-artwork.ts.
export const TEAM_ARTWORK_PLACEMENTS = ["LOGO", "SPONSOR_FRONT", "SPONSOR_BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "OTHER"] as const;
export type TeamArtworkPlacement = (typeof TEAM_ARTWORK_PLACEMENTS)[number];
export const TEAM_ARTWORK_INFO: Record<TeamArtworkPlacement, { label: string; hint: string }> = {
  LOGO: { label: "Team logo", hint: "Chest" },
  SPONSOR_FRONT: { label: "Sponsor (front)", hint: "Front, across the chest" },
  SPONSOR_BACK: { label: "Sponsor (back)", hint: "Back, above or below the number" },
  SLEEVE_LEFT: { label: "Left sleeve", hint: "Logo or badge" },
  SLEEVE_RIGHT: { label: "Right sleeve", hint: "Logo or badge" },
  OTHER: { label: "Other", hint: "Anything else: say where in the note" },
};
export const TEAM_ARTWORK_OTHER_MAX = 3;
export const TEAM_ARTWORK_NOTE_MAX = 200;
/** One artwork file of a team order (in the cart and on the order). */
export type TeamArtworkItem = { placement: TeamArtworkPlacement; uploadId?: number; url: string; name: string; note?: string | null };

/** A team order's artwork; older carts and orders only have the team logo. */
export function teamArtworkOf(item: {
  artwork?: TeamArtworkItem[] | null;
  teamArtwork?: unknown;
  logo?: { uploadId: number; url: string; name: string } | null;
  teamLogoUrl?: string | null;
  teamLogoName?: string | null;
}): TeamArtworkItem[] {
  if (item.artwork?.length) return item.artwork;
  if (Array.isArray(item.teamArtwork) && item.teamArtwork.length) return item.teamArtwork as TeamArtworkItem[];
  if (item.logo) return [{ placement: "LOGO", uploadId: item.logo.uploadId, url: item.logo.url, name: item.logo.name }];
  if (item.teamLogoUrl) return [{ placement: "LOGO", url: item.teamLogoUrl, name: item.teamLogoName ?? "logo" }];
  return [];
}

/** "Team logo, Left sleeve" style list of the places with artwork. */
export const teamArtworkSummary = (artwork: TeamArtworkItem[]) =>
  artwork.map((art) => TEAM_ARTWORK_INFO[art.placement]?.label ?? art.placement).join(", ");
