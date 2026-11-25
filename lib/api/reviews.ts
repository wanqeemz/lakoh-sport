import { API_URL } from "@/lib/config";

export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

/** A review as shown on the Home page (first name only). */
export type PublicReview = {
  id: number;
  rating: number;
  comment: string;
  name: string;
  avatarUrl: string | null;
  /** Photo / video urls (/uploads/reviews/…), in order. */
  media: string[];
  verified: boolean;
  createdAt: string;
};

export type ReviewSummary = { reviews: PublicReview[]; average: number | null; count: number };

/** The signed-in customer's own review. */
export type MyReview = { id: number; rating: number; comment: string; media: string[]; status: ReviewStatus; featured: boolean; createdAt: string; updatedAt: string };

export type AdminReview = MyReview & {
  verified: boolean;
  customer: { id: number; name: string; email: string; avatarUrl: string | null };
};

export class ReviewError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ReviewError(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Something went wrong", response.status);
  }
  return result as T;
}

export async function getHomeReviews(signal?: AbortSignal): Promise<ReviewSummary> {
  return (await read<{ data: ReviewSummary }>(await fetch(`${API_URL}/api/reviews`, { cache: "no-store", signal }))).data;
}

// --- Customer ---------------------------------------------------------------
function customerHeaders() {
  const token = localStorage.getItem("customerToken");
  if (!token) throw new ReviewError("Please sign in to write a review.", 401);
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

export async function getMyReview(signal?: AbortSignal): Promise<MyReview | null> {
  return (await read<{ data: MyReview | null }>(await fetch(`${API_URL}/api/reviews/me`, { headers: customerHeaders(), cache: "no-store", signal }))).data;
}

export async function saveMyReview(rating: number, comment: string, media: string[]): Promise<{ message: string; data: MyReview }> {
  return read(await fetch(`${API_URL}/api/reviews/me`, { method: "PUT", headers: customerHeaders(), body: JSON.stringify({ rating, comment, media }) }));
}

export const REVIEW_MEDIA_MAX = 6;
export const REVIEW_VIDEO_MAX = 2;

/** Upload one photo or video for the review (saved with the review when it is submitted). */
export async function uploadReviewMedia(file: File, signal?: AbortSignal): Promise<{ url: string; kind: "image" | "video" }> {
  const { Authorization } = customerHeaders();
  const body = new FormData();
  body.append("file", file);
  return (await read<{ data: { url: string; kind: "image" | "video" } }>(await fetch(`${API_URL}/api/reviews/media`, { method: "POST", headers: { Authorization }, body, signal }))).data;
}

export async function deleteMyReview(): Promise<void> {
  await read(await fetch(`${API_URL}/api/reviews/me`, { method: "DELETE", headers: customerHeaders() }));
}

// --- Office -----------------------------------------------------------------
function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new ReviewError("Admin session not found. Please log in again.", 401);
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

export type AdminReviewList = {
  data: AdminReview[];
  counts: Partial<Record<ReviewStatus, number>>;
  pagination: { page: number; total: number; totalPages: number };
};

export async function getAdminReviews(status: ReviewStatus | "ALL", page: number, signal?: AbortSignal): Promise<AdminReviewList> {
  const params = new URLSearchParams({ page: String(page) });
  if (status !== "ALL") params.set("status", status);
  return read(await fetch(`${API_URL}/api/admin/reviews?${params}`, { headers: adminHeaders(), cache: "no-store", signal }));
}

export async function updateAdminReview(id: number, change: { status?: ReviewStatus; featured?: boolean }) {
  return read<{ data: { id: number; status: ReviewStatus; featured: boolean } }>(
    await fetch(`${API_URL}/api/admin/reviews/${id}`, { method: "PATCH", headers: adminHeaders(), body: JSON.stringify(change) })
  );
}

export async function deleteAdminReview(id: number): Promise<void> {
  await read(await fetch(`${API_URL}/api/admin/reviews/${id}`, { method: "DELETE", headers: adminHeaders() }));
}
