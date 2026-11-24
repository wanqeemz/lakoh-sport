import { API_URL } from "@/lib/config";
import type { JerseyPlayer } from "@/lib/custom-jersey";
import type { JerseyStyle, TemplateDesign, designForRequest } from "@/lib/jersey-design";

/** Saved designs (profile › My Designs). */

export const SAVED_DESIGN_NAME_MAX = 60;

/** A saved design as shown on its card. */
export type SavedDesignSummary = {
  id: number;
  name: string;
  previewImageUrl: string;
  style: JerseyStyle | null;
  fabric: string | null;
  printNames: boolean;
  playerCount: number;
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
