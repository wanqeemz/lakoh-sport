// API ULASAN PRODUK: sahkan pesanan diterima, tulis/padam ulasan, paparan dan pengurusan Office.
import { API_URL } from "@/lib/config";

/**
 * "Order received" and product reviews (backend: src/routes/order-reviews.routes.ts).
 * The customer confirms delivery; then they can rate each product in the order.
 */

export type ReviewSummaryCounts = {
  average: number | null;
  count: number;
  /** Number of reviews per star (5 → 1). */
  breakdown: Record<string, number>;
};

export type ProductReview = {
  id: number;
  rating: number;
  comment: string;
  media: string[];
  /** What was bought, e.g. "PC 01 · M, L". */
  variant: string | null;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
};

export type ProductReviewPage = {
  summary: ReviewSummaryCounts;
  reviews: ProductReview[];
  pagination: { page: number; totalPages: number };
};

/** A product in a received order, with the customer's review of it (or null). */
export type OrderReviewItem = {
  productId: number;
  name: string;
  image: string | null;
  variant: string | null;
  review: { id: number; rating: number; comment: string; media: string[]; hidden: boolean; createdAt: string; updatedAt: string } | null;
};

export type AdminProductReview = {
  id: number;
  rating: number;
  comment: string;
  media: string[];
  hidden: boolean;
  variant: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: number; name: string; email: string; avatarUrl: string | null };
  product: { id: number; name: string; image: string | null };
  order: { id: number; orderNumber: string };
};

export type AdminProductReviewList = {
  data: AdminProductReview[];
  counts: { all: number; visible: number; hidden: number };
  pagination: { page: number; total: number; totalPages: number };
};

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Something went wrong. Please try again.");
  }
  return result as T;
}

function headers(kind: "customerToken" | "adminToken") {
  const token = localStorage.getItem(kind);
  if (!token) throw new Error("Please sign in again.");
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// --- Customer ---------------------------------------------------------------------

/** "Order received": the customer confirms the parcel arrived (Shipped → Delivered). */
// Pelanggan sahkan pesanan telah diterima.
export async function confirmOrderReceived(orderId: number) {
  return read<{ message: string }>(await fetch(`${API_URL}/api/orders/${orderId}/received`, { method: "POST", headers: headers("customerToken") }));
}

export async function getOrderReviews(orderId: number, signal?: AbortSignal) {
  return (await read<{ data: OrderReviewItem[] }>(await fetch(`${API_URL}/api/orders/${orderId}/reviews`, { headers: headers("customerToken"), cache: "no-store", signal }))).data;
}

// Simpan ulasan untuk satu produk dalam pesanan.
export async function saveProductReview(orderId: number, productId: number, input: { rating: number; comment: string; media: string[] }) {
  return read<{ message: string; data: NonNullable<OrderReviewItem["review"]> }>(
    await fetch(`${API_URL}/api/orders/${orderId}/reviews/${productId}`, { method: "PUT", headers: headers("customerToken"), body: JSON.stringify(input) })
  );
}

export async function deleteProductReview(orderId: number, productId: number) {
  return read<{ message: string }>(await fetch(`${API_URL}/api/orders/${orderId}/reviews/${productId}`, { method: "DELETE", headers: headers("customerToken") }));
}

/** Profile › My Review: the customer's product reviews and received items not yet rated. */
export type MyProductReviews = {
  reviews: (NonNullable<OrderReviewItem["review"]> & {
    variant: string | null;
    product: { id: number; name: string; image: string | null };
    order: { id: number; orderNumber: string };
  })[];
  toReview: (Omit<OrderReviewItem, "review"> & { order: { id: number; orderNumber: string } })[];
};

export async function getMyProductReviews(signal?: AbortSignal) {
  return (await read<{ data: MyProductReviews }>(await fetch(`${API_URL}/api/product-reviews/me`, { headers: headers("customerToken"), cache: "no-store", signal }))).data;
}

// --- Home page ----------------------------------------------------------------------

export type ReviewHighlights = {
  average: number | null;
  count: number;
  reviews: (ProductReview & { product: { id: number; name: string } })[];
};

/** The best (4★–5★) product reviews and the overall rating, for "What teams say". */
export async function getReviewHighlights(signal?: AbortSignal) {
  return (await read<{ data: ReviewHighlights }>(await fetch(`${API_URL}/api/product-reviews/highlights`, { cache: "no-store", signal }))).data;
}

// --- Product page -----------------------------------------------------------------

// Ulasan yang dipaparkan di halaman produk.
export async function getProductReviews(productId: number, page = 1, signal?: AbortSignal) {
  return (await read<{ data: ProductReviewPage }>(await fetch(`${API_URL}/api/products/${productId}/reviews?page=${page}`, { cache: "no-store", signal }))).data;
}

// --- Office ---------------------------------------------------------------------------

// --- Fungsi Office ---
export async function getAdminProductReviews(filter: "all" | "visible" | "hidden", page: number, signal?: AbortSignal) {
  return read<AdminProductReviewList>(
    await fetch(`${API_URL}/api/admin/product-reviews?filter=${filter}&page=${page}`, { headers: headers("adminToken"), cache: "no-store", signal })
  );
}

export async function setProductReviewHidden(id: number, hidden: boolean) {
  return read(await fetch(`${API_URL}/api/admin/product-reviews/${id}`, { method: "PATCH", headers: headers("adminToken"), body: JSON.stringify({ hidden }) }));
}

export async function deleteAdminProductReview(id: number) {
  return read(await fetch(`${API_URL}/api/admin/product-reviews/${id}`, { method: "DELETE", headers: headers("adminToken") }));
}
