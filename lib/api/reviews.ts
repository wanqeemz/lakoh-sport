// Muat naik gambar/video untuk ulasan produk.
import { API_URL } from "@/lib/config";

/** Photos and videos attached to a product review. */
export const REVIEW_MEDIA_MAX = 6;
export const REVIEW_VIDEO_MAX = 2;

export class ReviewError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Upload one photo or video for a product review (saved with the review when it is submitted). */
export async function uploadReviewMedia(file: File, signal?: AbortSignal): Promise<{ url: string; kind: "image" | "video" }> {
  const token = localStorage.getItem("customerToken");
  if (!token) throw new ReviewError("Please sign in to write a review.", 401);
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(`${API_URL}/api/product-reviews/media`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body, signal });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ReviewError(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Something went wrong", response.status);
  }
  return result.data;
}
