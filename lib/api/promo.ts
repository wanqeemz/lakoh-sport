// API KOD PROMO: semak kod di checkout dan pengurusan kod di Office.
import { API_URL } from "@/lib/config";

export type PromoType = "PERCENT" | "FIXED";

/** Result of checking a code against the cart (the order itself is priced again by the server). */
export type PromoCheck = { code: string; description: string | null; type: PromoType; value: number; discount: number };

export type PromoCode = {
  id: number;
  code: string;
  description: string | null;
  type: PromoType;
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  isActive: boolean;
  used: number;
  createdAt: string;
};

export type PromoCodeInput = Omit<PromoCode, "id" | "used" | "createdAt">;

export class PromoApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new PromoApiError(response.status === 401 ? "Please sign in to use a promo code." : result?.message || "Something went wrong", response.status);
  }
  return result.data as T;
}

// Semak kod promo dan dapatkan nilai diskaun.
export async function checkPromoCode(code: string, subtotal: number): Promise<PromoCheck> {
  const token = localStorage.getItem("customerToken");
  if (!token) throw new PromoApiError("Please sign in to use a promo code.", 401);
  return read(
    await fetch(`${API_URL}/api/promo-codes/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code, subtotal: Math.round(subtotal * 100) / 100 }),
    })
  );
}

/** "10% off" / "RM 5.00 off". */
export const promoLabel = (promo: { type: PromoType; value: number }) =>
  promo.type === "PERCENT" ? `${promo.value}% off` : `RM ${promo.value.toFixed(2)} off`;

// --- Office -----------------------------------------------------------------
function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new PromoApiError("Admin session not found. Please log in again.", 401);
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// --- Fungsi Office: senarai, simpan dan padam kod promo ---
export async function getAdminPromoCodes(signal?: AbortSignal): Promise<PromoCode[]> {
  return read(await fetch(`${API_URL}/api/admin/promo-codes`, { headers: adminHeaders(), cache: "no-store", signal }));
}

export async function saveAdminPromoCode(input: PromoCodeInput, id?: number): Promise<PromoCode> {
  return read(
    await fetch(`${API_URL}/api/admin/promo-codes${id ? `/${id}` : ""}`, {
      method: id ? "PUT" : "POST",
      headers: adminHeaders(),
      body: JSON.stringify(input),
    })
  );
}

export async function deleteAdminPromoCode(id: number): Promise<void> {
  const response = await fetch(`${API_URL}/api/admin/promo-codes/${id}`, { method: "DELETE", headers: adminHeaders() });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new PromoApiError(result?.message || "Unable to delete the promo code", response.status);
}
