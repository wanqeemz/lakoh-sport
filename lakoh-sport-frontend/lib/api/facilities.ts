// API TEMPAHAN PADANG serta fungsi bantuan format masa, wang dan hari tutup.
import { API_URL } from "@/lib/config";

// How far ahead a pitch can be booked (the server allows the same: BOOKING_DAYS_AHEAD).
export const BOOKING_DAYS_AHEAD = 30;
// Longest single booking, in whole hours (the server enforces the same).
export const MAX_BOOKING_HOURS = 4;
export type Facility = { id: number; name: string; description: string; location: string; hourlyRate: string | number; opensAt: number; closesAt: number; isActive: boolean };
export type FacilityInput = Omit<Facility, "id">;
export type FacilityBooking = { id: number; reference: string; facilityId: number; facilityName: string; location: string; startsAt: string; endsAt: string; total: string; expiresAt: string; paymentUrl: string | null; paymentMethod?: string | null; status: "PENDING" | "EXPIRED" | "CONFIRMED" | "COMPLETED" | "CANCELLED"; paymentStatus: "UNPAID" | "PAID" | "FAILED" | "REFUNDED"; notes: string | null; homeTeam?: string | null; awayTeam?: string | null; showOnHome?: boolean; customer?: { id: number; name: string; email: string; phone: string | null } };
/** Optional match details of a booking (team names). */
export type MatchDetails = { homeTeam: string; awayTeam: string };
export const TEAM_NAME_MAX = 60;
export const matchDetailsOf = (booking?: Pick<FacilityBooking, "homeTeam" | "awayTeam"> | null): MatchDetails => ({
  homeTeam: booking?.homeTeam ?? "",
  awayTeam: booking?.awayTeam ?? "",
});
/** A match shown on the home page (no customer details). */
export type UpcomingMatch = { id: number; facilityName: string; location: string; startsAt: string; endsAt: string; homeTeam: string | null; awayTeam: string | null };
export type BookingList = { data: FacilityBooking[]; pagination: { page: number; total: number; totalPages: number } };
// Fungsi asas untuk memanggil API padang (awam, pelanggan atau admin).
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

// --- Day status and closures (holidays, company closures, pitch maintenance) ---
export type DayStatus = "AVAILABLE" | "FULLY_BOOKED" | "CLOSED" | "MAINTENANCE";
export type ClosureKind = "HOLIDAY" | "CLOSED" | "MAINTENANCE";
/** Dates are Malaysian calendar days ("YYYY-MM-DD"), endDate inclusive. facilityId null = all of Lakoh Sport. */
export type Closure = {
  id: number;
  title: string;
  kind: ClosureKind;
  facilityId: number | null;
  facilityName: string | null;
  startDate: string;
  endDate: string;
  note: string | null;
  /** Office only: bookings already made for those days. */
  affectedBookings?: number;
};
export type ClosureInput = { title: string; kind: ClosureKind; facilityId: number | null; startDate: string; endDate: string; note?: string };
export type SlotState = "available" | "booked" | "past" | "closed";
export type DayAvailability = { status: DayStatus; closure: Closure | null; slots: { hour: number; available: boolean; state: SlotState }[] };
/** A pitch as listed for customers, with how today looks. */
export type PublicFacility = Facility & { today?: { date: string; status: DayStatus; closure: Closure | null } };

export const CLOSURE_KIND_LABEL: Record<ClosureKind, string> = { HOLIDAY: "Public holiday", CLOSED: "Closed", MAINTENANCE: "Under maintenance" };

export const closureCovers = (closure: Closure, date: string, facilityId: number) =>
  (closure.facilityId === null || closure.facilityId === facilityId) && closure.startDate <= date && date <= closure.endDate;

/** "27 Nov" or "27 – 29 Nov 2026" style range. */
// Senarai tarikh yang diliputi oleh satu penutupan.
export function closureDates(closure: Pick<Closure, "startDate" | "endDate">) {
  const format = (key: string, withYear: boolean) =>
    new Date(`${key}T00:00:00Z`).toLocaleDateString("en-MY", { timeZone: "UTC", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
  return closure.startDate === closure.endDate ? format(closure.startDate, true) : `${format(closure.startDate, false)} – ${format(closure.endDate, true)}`;
}
