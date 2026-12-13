// Peraturan dan pengesahan untuk TEMPAHAN PADANG (facility booking).
import { z } from "zod";
// Schema data padang (nama, waktu buka/tutup, harga sejam).
export const facilitySchema = z.object({
  name: z.string().trim().min(2).max(150), description: z.string().trim().max(5000), location: z.string().trim().min(2).max(250),
  hourlyRate: z.coerce.number().positive().max(100000).refine(value => Number.isInteger(Math.round(value * 1000000) / 10000), "Use at most two decimal places"),
  opensAt: z.number().int().min(0).max(23), closesAt: z.number().int().min(1).max(24), isActive: z.boolean(),
}).strict().refine(value => value.closesAt > value.opensAt, "Closing hour must be later than opening hour");
// A team name for a match (optional): letters, numbers, spaces and . & ' ( ) - only; "" = none.
export const teamNameSchema = z
  .string()
  .trim()
  .max(60, "Team name must not exceed 60 characters")
  .regex(/^[\p{L}\p{N} .&'()-]*$/u, "Team names can use letters, numbers, spaces and . & ' ( ) - only")
  .transform(value => value.replace(/\s+/g, " "));
// Match details (both optional): your team and the opponent. Paid bookings are listed
// on the home page whether or not names are given.
// Maklumat perlawanan (nama pasukan sendiri dan lawan) - pilihan.
export const matchSchema = z.object({
  homeTeam: teamNameSchema.default(""),
  awayTeam: teamNameSchema.default(""),
}).strict()
  .refine(value => !value.awayTeam || value.homeTeam, { message: "Enter your team name too", path: ["homeTeam"] });
// Schema tempahan: padang, tarikh, jam mula dan bilangan jam.
export const bookingSchema = z.object({
  facilityId: z.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startHour: z.number().int().min(0).max(23), hours: z.number().int().min(1).max(4), notes: z.string().trim().max(500).default(""),
  homeTeam: teamNameSchema.default(""), awayTeam: teamNameSchema.default(""),
}).strict()
  .refine(value => !value.awayTeam || value.homeTeam, { message: "Enter your team name too", path: ["homeTeam"] });
export const idSchema = z.coerce.number().int().positive().safe();
export const pageSchema = z.coerce.number().int().min(1).max(100000).default(1);
/** How far ahead customers can book a pitch. Keep in sync with lakoh-sport-frontend/app/(storefront)/facilities/page.tsx. */
// Pelanggan boleh menempah sehingga 30 hari ke hadapan.
export const BOOKING_DAYS_AHEAD = 30;

// Tukar tarikh 'YYYY-MM-DD' kepada hari tempahan (waktu Malaysia).
export function bookingDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("INVALID_DATE");
  const calendar = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0,10) !== date) throw new Error("INVALID_DATE");
  return new Date(`${date}T00:00:00+08:00`);
}
// Kira masa mula dan tamat tempahan, dan pastikan ia dalam waktu operasi padang
// serta bukan pada masa yang sudah lepas.
export function bookingWindow(date: string, startHour: number, hours: number, facility: { opensAt: number; closesAt: number }, now = new Date()) {
  const day = bookingDay(date);
  if (startHour < facility.opensAt || startHour + hours > facility.closesAt) throw new Error("OUTSIDE_HOURS");
  const startsAt = new Date(day.getTime() + startHour * 3600000);
  const endsAt = new Date(startsAt.getTime() + hours * 3600000);
  if (startsAt <= now || startsAt.getTime() > now.getTime() + BOOKING_DAYS_AHEAD * 86400000) throw new Error("INVALID_BOOKING_TIME");
  return { startsAt, endsAt, slots: Array.from({ length: hours }, (_, hour) => ({ startsAt: new Date(startsAt.getTime() + hour * 3600000) })) };
}
