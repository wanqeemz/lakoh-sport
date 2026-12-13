// API PENGHANTARAN: kadar, sebut harga kos penghantaran dan tetapan Office.
import { API_URL } from "@/lib/config";
import type { CartItem } from "@/lib/types/cart";

/** Courier rate card (Office > Settings > Delivery). Prices in RM, weights in grams. */
export type ShippingRates = {
  westFirstKg: number;
  westExtraKg: number;
  eastFirstKg: number;
  eastExtraKg: number;
  freeShippingMin: number | null;
  packagingGrams: number;
  jerseyGrams: number;
  pantsGrams: number;
  socksGrams: number;
  accessoryGrams: number;
  customJerseyGrams: number;
  updatedAt?: string;
};

export type ShippingQuote = {
  zone: "WEST" | "EAST";
  zoneLabel: string;
  grams: number;
  fee: number;
  free: boolean;
};

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong");
  return result.data as T;
}

export async function getShippingRates(): Promise<ShippingRates> {
  return read(await fetch(`${API_URL}/api/shipping/rates`, { cache: "no-store" }));
}

/** The delivery charge for this cart to this state, worked out by the server (the amount charged). */
// Kira kos penghantaran untuk troli berdasarkan negeri.
export async function quoteShipping(state: string, items: CartItem[], signal?: AbortSignal): Promise<ShippingQuote> {
  // A team order is priced and weighed like the same number of that jersey.
  const products = items.flatMap((item) =>
    item.type === "CUSTOM_JERSEY" ? [] : [{ productId: item.productId, quantity: item.type === "TEAM_ORDER" ? item.players.length : item.quantity }]
  );
  const customJerseys = items.reduce((sum, item) => sum + (item.type === "CUSTOM_JERSEY" ? item.players.length : 0), 0);
  // Jerseys per fabric, so fabric surcharges count towards free delivery.
  const perFabric = new Map<string, number>();
  for (const item of items) {
    if (item.type === "CUSTOM_JERSEY" && item.fabric) perFabric.set(item.fabric.code, (perFabric.get(item.fabric.code) ?? 0) + item.players.length);
  }
  const fabrics = [...perFabric].map(([code, quantity]) => ({ code, quantity }));
  return read(
    await fetch(`${API_URL}/api/shipping/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state, products, customJerseys, fabrics }),
      signal,
    })
  );
}

export const formatKg = (grams: number) => `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1)} kg`;

// --- Office ---------------------------------------------------------------
function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin session not found. Please log in again.");
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// --- Fungsi Office ---
export async function getAdminShippingRates(): Promise<ShippingRates> {
  return read(await fetch(`${API_URL}/api/admin/shipping-settings`, { headers: adminHeaders(), cache: "no-store" }));
}

export async function saveAdminShippingRates(rates: Omit<ShippingRates, "updatedAt">): Promise<ShippingRates> {
  return read(await fetch(`${API_URL}/api/admin/shipping-settings`, { method: "PUT", headers: adminHeaders(), body: JSON.stringify(rates) }));
}
