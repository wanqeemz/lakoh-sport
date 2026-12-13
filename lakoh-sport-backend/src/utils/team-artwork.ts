// PESANAN PASUKAN: fail logo/penaja untuk setiap tempat pada jersi (dada, belakang, lengan ...).
import type { Prisma } from "../generated/prisma/client";

/**
 * Team orders of shop jerseys: optional artwork files, each for one place on the
 * jersey. Keep in step with lakoh-sport-frontend/lib/team-order.ts.
 */
export const TEAM_ARTWORK_PLACEMENTS = ["LOGO", "SPONSOR_FRONT", "SPONSOR_BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "OTHER"] as const;
export type TeamArtworkPlacement = (typeof TEAM_ARTWORK_PLACEMENTS)[number];

export const TEAM_ARTWORK_LABEL: Record<TeamArtworkPlacement, string> = {
  LOGO: "Team logo (chest)",
  SPONSOR_FRONT: "Sponsor (front)",
  SPONSOR_BACK: "Sponsor (back)",
  SLEEVE_LEFT: "Left sleeve",
  SLEEVE_RIGHT: "Right sleeve",
  OTHER: "Other",
};

/** How many files of "Other" a team order may add (every other place takes one). */
export const TEAM_ARTWORK_OTHER_MAX = 3;

/** One artwork file as stored on the order line (`order_items.teamArtwork`). */
export type TeamArtwork = { placement: TeamArtworkPlacement; url: string; name: string; note: string | null };

/**
 * Order lines that are made to order and go through Design & production:
 * customer-designed (3D) jerseys and team orders of shop jerseys (names, numbers, artwork).
 */
export const productionItemsWhere: Prisma.OrderItemWhereInput = {
  OR: [{ previewImageUrl: { not: null } }, { productId: { not: null }, players: { some: {} } }],
};
