// DRAF DESIGNER: simpan kerja yang belum siap dalam pelayar supaya tidak hilang.
import { JERSEY_SIZES, type JerseyPlayer } from "@/lib/custom-jersey";
import { isCurrentDesign, type JerseyDesign } from "@/lib/jersey-design";

/**
 * Unsaved work on a new jersey, kept in this browser so the customer can come
 * back to it later (closing the tab, logging in, refreshing). Only for new
 * designs; editing a cart item or an order already has its saved copy.
 */
const DRAFT_KEY = "lakoh-jersey-draft-v1";
// Drafts older than this are forgotten.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export type DesignerDraft = { design: JerseyDesign; players: JerseyPlayer[]; savedAt: number };

const isPlayer = (value: unknown): value is JerseyPlayer => {
  const p = value as JerseyPlayer;
  return (
    typeof p === "object" &&
    p !== null &&
    typeof p.name === "string" &&
    typeof p.number === "string" &&
    (JERSEY_SIZES as readonly string[]).includes(p.size)
  );
};

// Baca draf yang disimpan.
export function readDraft(): DesignerDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as DesignerDraft;
    if (
      !isCurrentDesign(draft.design) ||
      !Array.isArray(draft.players) ||
      !draft.players.length ||
      !draft.players.every(isPlayer) ||
      typeof draft.savedAt !== "number" ||
      Date.now() - draft.savedAt > MAX_AGE_MS
    ) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

// Simpan draf.
export function writeDraft(design: JerseyDesign, players: JerseyPlayer[]) {
  try {
    const draft: DesignerDraft = { design, players, savedAt: Date.now() };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {}
}

// Padam draf.
export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
}
