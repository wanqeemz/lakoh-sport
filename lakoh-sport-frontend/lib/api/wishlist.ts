// API WISHLIST dan makluman stok kembali (Notify me).
import { API_URL } from "@/lib/config";

/**
 * Wishlist (heart on products, Profile › Wishlist) and "Notify me when it's back"
 * alerts for sold-out sizes. Both need a signed-in customer.
 */

export type WishlistProduct = {
  id: number;
  name: string;
  price: string;
  image: string | null;
  category: string;
  isActive: boolean;
  inStock: boolean;
  addedAt: string;
};

/** Fired after the wishlist changes, so every heart on the page stays in step. */
export const WISHLIST_EVENT = "lakoh-wishlist-changed";

const customerToken = () => {
  try {
    return localStorage.getItem("customerToken");
  } catch {
    return null;
  }
};

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const token = customerToken();
  if (!token) throw new Error("Please log in first.");
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(response.status === 401 ? "Your session has expired. Please log in again." : result?.message || "Something went wrong. Please try again.");
  }
  return result as T;
}

export const getWishlist = (signal?: AbortSignal) => call<{ data: WishlistProduct[] }>("GET", "/api/wishlist", undefined, signal).then((result) => result.data);
export const getWishlistIds = (signal?: AbortSignal) => call<{ data: number[] }>("GET", "/api/wishlist/ids", undefined, signal).then((result) => result.data);

// Tambah atau buang produk dari wishlist.
export async function setWishlisted(productId: number, wanted: boolean) {
  const result = await call<{ message: string }>(wanted ? "PUT" : "DELETE", `/api/wishlist/${productId}`);
  window.dispatchEvent(new CustomEvent(WISHLIST_EVENT, { detail: { productId, wanted } }));
  return result.message;
}

// --- Back-in-stock alerts ------------------------------------------------------------

export type StockAlertKey = { color: string; size: string };

export const getStockAlerts = (productId: number, signal?: AbortSignal) =>
  call<{ data: StockAlertKey[] }>("GET", `/api/stock-alerts?productId=${productId}`, undefined, signal).then((result) => result.data);

export const addStockAlert = (productId: number, key: StockAlertKey) =>
  call<{ message: string }>("POST", "/api/stock-alerts", { productId, ...key }).then((result) => result.message);

export const removeStockAlert = (productId: number, key: StockAlertKey) =>
  call<{ message: string }>(
    "DELETE",
    `/api/stock-alerts?${new URLSearchParams({ productId: String(productId), color: key.color, size: key.size })}`
  ).then((result) => result.message);
