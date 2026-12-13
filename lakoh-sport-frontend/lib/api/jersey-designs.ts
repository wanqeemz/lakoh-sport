// API REKA BENTUK JERSI TERSIMPAN: simpan, buka, namakan semula, kongsi dan galeri.
import { API_URL } from "@/lib/config";
import type { JerseyPlayer } from "@/lib/custom-jersey";
import type { JerseyStyle, TemplateDesign, designForRequest } from "@/lib/jersey-design";

/** Saved designs (profile › My Designs). */

export const SAVED_DESIGN_NAME_MAX = 60;

export type DesignGalleryStatus = "PRIVATE" | "PENDING" | "APPROVED" | "REJECTED";

/** A saved design as shown on its card. */
export type SavedDesignSummary = {
  id: number;
  name: string;
  previewImageUrl: string;
  style: JerseyStyle | null;
  fabric: string | null;
  printNames: boolean;
  playerCount: number;
  /** Home page gallery: PRIVATE until shared, PENDING until Lakoh Sport approves it. */
  galleryStatus: DesignGalleryStatus;
  /** Share link token (view-only page for teammates); null = no link. */
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
};

/** A saved design with everything the designer needs to open it. */
export type SavedDesign = SavedDesignSummary & { design: TemplateDesign; players: JerseyPlayer[] };

export type SavedDesignInput = {
  name: string;
  design: ReturnType<typeof designForRequest>;
  previewUploadId: number;
  players: JerseyPlayer[];
};

export class SavedDesignError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "SavedDesignError";
  }
}

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new SavedDesignError(
      response.status === 401
        ? "Your session has expired. Please log in again."
        : result?.message || "Something went wrong. Please try again.",
      response.status
    );
  }
  return result as T;
}

function headers(token: string) {
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// Senarai reka bentuk milik pelanggan.
export async function getSavedDesigns(token: string, signal?: AbortSignal) {
  return read<{ data: SavedDesignSummary[]; limit: number }>(
    await fetch(`${API_URL}/api/jersey-designs`, { headers: headers(token), cache: "no-store", signal })
  );
}

export async function getSavedDesign(token: string, id: number, signal?: AbortSignal): Promise<SavedDesign> {
  const result = await read<{ data: SavedDesign }>(
    await fetch(`${API_URL}/api/jersey-designs/${id}`, { headers: headers(token), cache: "no-store", signal })
  );
  return result.data;
}

/** Save a new design, or overwrite design `id`. */
// Simpan reka bentuk baru atau kemas kini yang sedia ada.
export async function saveDesign(token: string, input: SavedDesignInput, id?: number): Promise<SavedDesignSummary> {
  const result = await read<{ data: SavedDesignSummary }>(
    await fetch(`${API_URL}/api/jersey-designs${id ? `/${id}` : ""}`, {
      method: id ? "PUT" : "POST",
      headers: headers(token),
      body: JSON.stringify(input),
    })
  );
  return result.data;
}

export async function renameDesign(token: string, id: number, name: string): Promise<SavedDesignSummary> {
  const result = await read<{ data: SavedDesignSummary }>(
    await fetch(`${API_URL}/api/jersey-designs/${id}`, { method: "PATCH", headers: headers(token), body: JSON.stringify({ name }) })
  );
  return result.data;
}

export async function deleteDesign(token: string, id: number): Promise<void> {
  await read(await fetch(`${API_URL}/api/jersey-designs/${id}`, { method: "DELETE", headers: headers(token) }));
}

/** Share a saved design to the Home page gallery (shown once approved), or make it private again. */
export async function shareDesign(token: string, id: number, share: boolean): Promise<SavedDesignSummary> {
  const result = await read<{ data: SavedDesignSummary }>(
    await fetch(`${API_URL}/api/jersey-designs/${id}/share`, { method: "PATCH", headers: headers(token), body: JSON.stringify({ share }) })
  );
  return result.data;
}

// --- Share link (teammates view the design before ordering) -----------------------

/** The page teammates open: /designs/shared/<token>. */
export const shareLinkUrl = (shareToken: string) => `${window.location.origin}/designs/shared/${shareToken}`;

// Cipta pautan kongsi untuk rakan sepasukan.
export async function createShareLink(token: string, id: number): Promise<SavedDesignSummary> {
  const result = await read<{ data: SavedDesignSummary }>(
    await fetch(`${API_URL}/api/jersey-designs/${id}/share-link`, { method: "POST", headers: headers(token) })
  );
  return result.data;
}

export async function removeShareLink(token: string, id: number): Promise<SavedDesignSummary> {
  const result = await read<{ data: SavedDesignSummary }>(
    await fetch(`${API_URL}/api/jersey-designs/${id}/share-link`, { method: "DELETE", headers: headers(token) })
  );
  return result.data;
}

/** What a shared link shows (no player names). */
export type SharedDesign = {
  name: string;
  previewImageUrl: string;
  style: JerseyStyle | null;
  fabric: string | null;
  printNames: boolean;
  playerCount: number;
  sizes: Record<string, number>;
  designer: string;
  updatedAt: string;
};

export async function getSharedDesign(shareToken: string, signal?: AbortSignal): Promise<SharedDesign> {
  const result = await read<{ data: SharedDesign }>(
    await fetch(`${API_URL}/api/jersey-designs/shared/${encodeURIComponent(shareToken)}`, { cache: "no-store", signal })
  );
  return result.data;
}

// --- Home page gallery ---------------------------------------------------------

export type GalleryDesign = {
  id: number;
  name: string;
  /** Front and back side by side (2:1), rendered from the 3D model. */
  previewImageUrl: string;
  style: JerseyStyle | null;
  /** The customer's first name. */
  designer: string;
};

// Galeri awam reka bentuk yang diluluskan.
export async function getDesignGallery(signal?: AbortSignal): Promise<GalleryDesign[]> {
  const result = await read<{ data: GalleryDesign[] }>(await fetch(`${API_URL}/api/jersey-designs/gallery`, { cache: "no-store", signal }));
  return result.data;
}

// --- Office: approve shared designs ----------------------------------------------

export type ReviewedGalleryStatus = Exclude<DesignGalleryStatus, "PRIVATE">;

export type AdminSharedDesign = SavedDesignSummary & {
  galleryAt: string | null;
  customer: { id: number; name: string; email: string };
};

export type AdminSharedDesignList = {
  data: AdminSharedDesign[];
  counts: Partial<Record<ReviewedGalleryStatus, number>>;
  pagination: { page: number; total: number; totalPages: number };
  homeLimit: number;
};

function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new SavedDesignError("Admin session not found. Please log in again.", 401);
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// --- Fungsi Office: semak dan lulus reka bentuk galeri ---
export async function getAdminSharedDesigns(status: ReviewedGalleryStatus | "ALL", page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page) });
  if (status !== "ALL") params.set("status", status);
  return read<AdminSharedDesignList>(
    await fetch(`${API_URL}/api/admin/jersey-designs?${params}`, { headers: adminHeaders(), cache: "no-store", signal })
  );
}

export async function reviewSharedDesign(id: number, status: "APPROVED" | "REJECTED") {
  return read<{ data: AdminSharedDesign }>(
    await fetch(`${API_URL}/api/admin/jersey-designs/${id}`, { method: "PATCH", headers: adminHeaders(), body: JSON.stringify({ status }) })
  );
}
