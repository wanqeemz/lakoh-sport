import { API_URL } from "@/lib/config";

// How far ahead a pitch can be booked (the server allows the same: BOOKING_DAYS_AHEAD).
export const BOOKING_DAYS_AHEAD = 30;
// Longest single booking, in whole hours (the server enforces the same).
export const MAX_BOOKING_HOURS = 4;
export type Facility = { id: number; name: string; description: string; location: string; hourlyRate: string | number; opensAt: number; closesAt: number; isActive: boolean };
export type FacilityInput = Omit<Facility, "id">;
export type FacilityBooking = { id: number; reference: string; facilityId: number; facilityName: string; location: string; startsAt: string; endsAt: string; total: string; expiresAt: string; paymentUrl: string | null; status: "PENDING" | "EXPIRED" | "CONFIRMED" | "COMPLETED" | "CANCELLED"; paymentStatus: "UNPAID" | "PAID" | "FAILED" | "REFUNDED"; notes: string | null; customer?: { id: number; name: string; email: string; phone: string | null } };
export type BookingList = { data: FacilityBooking[]; pagination: { page: number; total: number; totalPages: number } };
export async function facilityRequest<T>(path: string, options: RequestInit = {}, auth?: "customer" | "admin"): Promise<T> {
  const token = auth ? localStorage.getItem(auth === "admin" ? "adminToken" : "customerToken") : null;
  if (auth && !token) throw new Error("Please sign in to continue.");
  const response = await fetch(`${API_URL}/api${path}`, { ...options, cache: "no-store", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to process facility request");
  return result as T;
}
export const facilityMoney = (value: string | number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(value));
export const facilityTime = (value: string) => new Date(value).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" });
export const hourLabel = (hour: number) => hour === 24 ? "12:00 AM (next day)" : `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;
export const malaysiaDate = (offset = 0) => new Date(Date.now() + (8 * 60 * 60 * 1000) + offset * 86400000).toISOString().slice(0,10);
