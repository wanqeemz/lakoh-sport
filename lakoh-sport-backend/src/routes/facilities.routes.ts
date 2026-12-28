// ROUTE TEMPAHAN PADANG: senarai padang, kekosongan slot, tempahan pelanggan
// dan pengurusan padang/penutupan di Office.
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { facilitySchema, bookingSchema, matchSchema, idSchema, pageSchema, bookingDay, bookingWindow, BOOKING_DAYS_AHEAD } from "../utils/booking";
import { expireCheckoutSessions } from "../utils/stripe";
import { ClosedDayError, closureJson, closureOn, closuresBetween, dateValue, malaysiaDateKey, statusOfClosure, type DayStatus } from "../utils/closures";

// Tiga router: facilitiesRouter (awam, /api/facilities), facilityBookingsRouter (pelanggan, /api/facility-bookings) dan adminFacilitiesRouter (Office).
export const facilitiesRouter = Router();
export const facilityBookingsRouter = Router();
export const adminFacilitiesRouter = Router();
// Route Office di fail ini: padang dan penutupan untuk ADMIN sahaja; tempahan untuk ADMIN dan SALES_ADMIN.
adminFacilitiesRouter.use(authenticateAdmin);
adminFacilitiesRouter.use("/facilities", authorizeAdmin("ADMIN"));
adminFacilitiesRouter.use("/facility-bookings", authorizeAdmin("ADMIN", "SALES_ADMIN"));
// Lepaskan slot yang ditahan tetapi tidak dibayar dalam masa yang ditetapkan.
/**
 * FUNGSI: expireHolds
 * APA: Sebelum membuat tempahan baru, lepaskan tahanan lama padang ini yang sudah lebih 15 minit tanpa bayaran
 *   (padam slot dan tandakan EXPIRED), supaya jam itu boleh ditempah.
 */
async function expireHolds(tx: Prisma.TransactionClient, facilityId: number) {
  const now = new Date();
  await tx.facilityBookingSlot.deleteMany({ where: { facilityId, booking: { status: "PENDING", expiresAt: { lte: now } } } });
  await tx.facilityBooking.updateMany({ where: { facilityId, status: "PENDING", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
}
// customerSelect: maklumat pelanggan yang Office perlukan dalam senarai tempahan (id, nama, email, telefon).
const customerSelect = { id: true, name: true, email: true, phone: true } as const;
/**
 * FUNGSI: failure
 * APA: Tukar ralat kepada jawapan HTTP yang jelas, di satu tempat untuk semua route fail ini.
 * PENTING: ralat Prisma P2002 bermaksud "nilai unik bertembung". Jadual FacilityBookingSlot ada kekangan unik
 *   (facilityId + startsAt), jadi jika dua orang menempah jam yang sama pada saat yang sama, pangkalan data
 *   sendiri menolak yang kedua. Ia dijawab sebagai "That time has just been booked".
 */
function failure(res: import("express").Response, error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const errors: Record<string, [number, string]> = {
    NOT_FOUND: [404, "Facility or booking not found"], UNAVAILABLE: [409, "This facility is not available for booking"],
    SLOT_TAKEN: [409, "That time has just been booked. Please choose another slot."],
    INVALID_DATE: [400, "Enter a valid date"], OUTSIDE_HOURS: [400, "Booking must fit within the facility opening hours"],
    INVALID_BOOKING_TIME: [400, `Choose a future time within the next ${BOOKING_DAYS_AHEAD} days`],
    CANNOT_CANCEL: [409, "Only upcoming, unpaid bookings can be cancelled online. Contact the facility for assistance."],
    INVALID_TRANSITION: [409, "This action is not available for the current booking status"],
  };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ success: false, message: errors.SLOT_TAKEN![1] });
  const known = errors[message];
  return res.status(known?.[0] ?? 500).json({ success: false, message: known?.[1] ?? "Unable to process facility request. Please try again." });
}

// SlotState: keadaan satu slot jam: available (boleh ditempah), booked (sudah diambil), past (sudah lepas), closed (hari tutup).
type SlotState = "available" | "booked" | "past" | "closed";
/**
 * One day at one pitch: each hourly slot and the day's status.
 *   CLOSED / MAINTENANCE  a closure covers the day (company holiday, closure or pitch maintenance)
 *   FULLY_BOOKED          every remaining slot is taken
 *   AVAILABLE             at least one slot can be booked
 * A day with no time left (opening hours over) counts as CLOSED, with no closure.
 */
// Kira slot jam yang kosong/penuh bagi satu padang pada satu tarikh.
/**
 * FUNGSI: dayAvailability
 * APA: Kira keadaan setiap slot jam bagi satu padang pada satu tarikh, dan status hari itu.
 * INPUT: facility (id, jam buka dan tutup) dan date ("2026-12-19").
 * OUTPUT: { status, closure, slots[] }, setiap slot { hour, available, state }.
 * CARA:
 *   1. Jika ada penutupan (cuti, penyelenggaraan) pada hari itu, semua slot "closed".
 *   2. Jika tidak, ambil slot yang sudah diambil oleh tempahan CONFIRMED, atau PENDING yang masih dalam tempoh tahanan.
 *   3. Untuk setiap jam antara buka dan tutup: lepas -> past, diambil -> booked, selain itu -> available.
 *   4. Status hari: tutup / penuh (FULLY_BOOKED) / ada kosong (AVAILABLE).
 */
async function dayAvailability(facility: { id: number; opensAt: number; closesAt: number }, date: string) {
  const day = bookingDay(date);
  const end = new Date(day.getTime() + 86400000);
  const now = Date.now();
  const closure = await closureOn(prisma, facility.id, date);
  const taken = closure ? [] : await prisma.facilityBookingSlot.findMany({ where: { facilityId: facility.id, startsAt: { gte: day, lt: end }, booking: { OR: [{ status: "CONFIRMED" }, { status: "COMPLETED" }, { status: "PENDING", expiresAt: { gt: new Date() } }] } }, select: { startsAt: true } });
  const slots = Array.from({ length: facility.closesAt - facility.opensAt }, (_, index) => {
    const hour = facility.opensAt + index;
    const startsAt = new Date(day.getTime() + hour * 3600000).getTime();
    const state: SlotState = closure ? "closed" : startsAt <= now ? "past" : taken.some(slot => slot.startsAt.getTime() === startsAt) ? "booked" : "available";
    return { hour, available: state === "available", state };
  });
  const upcoming = slots.filter(slot => slot.state !== "past");
  const status: DayStatus = closure ? statusOfClosure(closure.kind) : upcoming.length === 0 ? "CLOSED" : upcoming.some(slot => slot.available) ? "AVAILABLE" : "FULLY_BOOKED";
  return { status, closure: closure ? closureJson(closure) : null, slots };
}

// GET: senarai padang untuk pelanggan.
// ROUTE: GET /api/facilities (AWAM) - senarai padang yang aktif, bersama status hari ini untuk kad setiap padang.
facilitiesRouter.get("/", async (_req, res) => {
  try {
    const facilities = await prisma.facility.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
    // Today's status for each pitch (shown on its card).
    const today = malaysiaDateKey();
    const data = await Promise.all(facilities.map(async facility => {
      const { status, closure } = await dayAvailability(facility, today);
      return { ...facility, today: { date: today, status, closure } };
    }));
    return res.json({ success: true, data });
  }
  catch (error) { return failure(res, error); }
});
// Holidays, closures and maintenance from today on (default: the booking window).
// GET /api/facilities/matches: upcoming (and live) games for the home page: every confirmed,
// paid booking the office hasn't taken off. Team names only, no customer details.
/**
 * ROUTE: GET /api/facilities/matches (AWAM) - perlawanan akan datang untuk laman utama.
 * Hanya tempahan CONFIRMED, PAID, belum tamat, dan dibenarkan dipaparkan. Hanya nama pasukan, tiada maklumat peribadi pelanggan.
 */
facilitiesRouter.get("/matches", async (_req, res) => {
  try {
    const matches = await prisma.facilityBooking.findMany({
      where: { showOnHome: true, status: "CONFIRMED", paymentStatus: "PAID", endsAt: { gt: new Date() } },
      select: { id: true, facilityName: true, location: true, startsAt: true, endsAt: true, homeTeam: true, awayTeam: true },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: 6,
    });
    return res.json({ success: true, data: matches });
  } catch (error) { return failure(res, error); }
});
// GET /closures: hari padang ditutup.
// ROUTE: GET /api/facilities/closures (AWAM) - hari tutup dan penyelenggaraan dari hari ini (lalai: tempoh tempahan 30 hari).
facilitiesRouter.get("/closures", async (req, res) => {
  const days = z.coerce.number().int().min(1).max(366).default(BOOKING_DAYS_AHEAD).safeParse(req.query.days);
  if (!days.success) return res.status(400).json({ success: false, message: "Invalid range" });
  try {
    const closures = await closuresBetween(prisma, malaysiaDateKey(), malaysiaDateKey(days.data));
    return res.json({ success: true, data: closures.map(closureJson) });
  } catch (error) { return failure(res, error); }
});
// GET /:id/availability: slot kosong bagi satu tarikh.
/**
 * ROUTE: GET /api/facilities/:id/availability?date=YYYY-MM-DD (AWAM)
 * Slot setiap jam untuk tarikh itu. Tarikh mesti antara hari ini dan 30 hari ke hadapan.
 */
facilitiesRouter.get("/:id/availability", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success || typeof req.query.date !== "string") return res.status(400).json({ success: false, message: "Invalid facility or date" });
  try {
    const day = bookingDay(req.query.date);
    const end = new Date(day.getTime() + 86400000);
    if (end < new Date() || day.getTime() > Date.now() + BOOKING_DAYS_AHEAD * 86400000) throw new Error("INVALID_BOOKING_TIME");
    const facility = await prisma.facility.findFirst({ where: { id: id.data, isActive: true } });
    if (!facility) throw new Error("NOT_FOUND");
    return res.json({ success: true, data: { facility, ...(await dayAvailability(facility, req.query.date)) } });
  } catch (error) { return failure(res, error); }
});
// Semua route /api/facility-bookings di bawah: pelanggan mesti log masuk.
facilityBookingsRouter.use(authenticate);
// POST: pelanggan buat tempahan (slot ditahan sementara menunggu bayaran).
/**
 * ROUTE: POST /api/facility-bookings  (TEMPAH PADANG)
 * INPUT: facilityId, date, startHour, hours (1 hingga 4), nota, nama pasukan (pilihan). Disemak oleh bookingSchema (Zod).
 * LANGKAH (dalam transaksi):
 *   1. Kunci baris padang, supaya tempahan serentak untuk padang yang sama diproses satu demi satu.
 *   2. Padang mesti wujud dan aktif.
 *   3. Lepaskan tahanan lama yang tamat (expireHolds).
 *   4. bookingWindow(): pastikan masa dalam waktu operasi dan dalam 30 hari.
 *   5. Hari tutup -> ditolak dengan nama penutupan.
 *   6. Mana-mana jam sudah diambil -> SLOT_TAKEN.
 *   7. Cipta tempahan: rujukan FB-<UUID>, TAHAN 15 MINIT (expiresAt), jumlah = kadar sejam x bilangan jam,
 *      dan satu baris FacilityBookingSlot untuk setiap jam.
 * OUTPUT: 201 tempahan PENDING. Pelanggan kemudian membayar melalui facility-payments.routes.ts.
 */
facilityBookingsRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || "Invalid booking" });
  try {
    const input = parsed.data;
    const booking = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facilities WHERE id = ${input.facilityId} FOR UPDATE`;
      const facility = await tx.facility.findUnique({ where: { id: input.facilityId } });
      if (!facility) throw new Error("NOT_FOUND");
      if (!facility.isActive) throw new Error("UNAVAILABLE");
      await expireHolds(tx, facility.id);
      const window = bookingWindow(input.date, input.startHour, input.hours, facility);
      // Holidays, closures and maintenance: no bookings that day.
      const closure = await closureOn(tx, facility.id, input.date);
      if (closure) throw new ClosedDayError(closure);
      const existing = await tx.facilityBookingSlot.count({ where: { facilityId: facility.id, startsAt: { gte: window.startsAt, lt: window.endsAt } } });
      if (existing) throw new Error("SLOT_TAKEN");
      return tx.facilityBooking.create({ data: {
        reference: `FB-${randomUUID().toUpperCase()}`, customerId: req.customerId!, facilityId: facility.id,
        facilityName: facility.name, location: facility.location, startsAt: window.startsAt, endsAt: window.endsAt,
        expiresAt: new Date(Date.now() + 15 * 60000), total: facility.hourlyRate.mul(input.hours), notes: input.notes || null,
        homeTeam: input.homeTeam || null, awayTeam: input.awayTeam || null,
        slots: { create: window.slots.map(slot => ({ ...slot, facilityId: facility.id })) },
      } });
    });
    return res.status(201).json({ success: true, data: booking });
  } catch (error) {
    if (error instanceof ClosedDayError) {
      const what = error.closure.kind === "MAINTENANCE" ? "under maintenance" : "closed";
      return res.status(409).json({ success: false, message: `The pitch is ${what} on that day (${error.closure.title}). Please choose another date.` });
    }
    return failure(res, error);
  }
});
// GET: senarai tempahan milik pelanggan.
// ROUTE: GET /api/facility-bookings - tempahan pelanggan ini sendiri, terbaru dahulu, 10 setiap halaman.
facilityBookingsRouter.get("/", async (req: AuthRequest, res) => {
  const page = pageSchema.safeParse(req.query.page);
  if (!page.success) return res.status(400).json({ success: false, message: "Invalid page" });
  try {
    const where = { customerId: req.customerId! };
    const [total, data] = await prisma.$transaction([prisma.facilityBooking.count({ where }), prisma.facilityBooking.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page.data - 1) * 10, take: 10 })]);
    return res.json({ success: true, data, pagination: { page: page.data, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
  } catch (error) { return failure(res, error); }
});
// PATCH /api/facility-bookings/:id/match { homeTeam, awayTeam }
// ROUTE: PATCH /api/facility-bookings/:id/match - pelanggan ubah nama pasukan sebelum tempahan tamat (dipaparkan di laman utama).
facilityBookingsRouter.patch("/:id/match", async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  const match = matchSchema.safeParse(req.body);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  if (!match.success) return res.status(400).json({ success: false, message: match.error.issues[0]?.message || "Invalid match details" });
  try {
    const current = await prisma.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId! } });
    if (!current) throw new Error("NOT_FOUND");
    if (!(["PENDING", "CONFIRMED"] as string[]).includes(current.status) || current.endsAt <= new Date()) {
      return res.status(409).json({ success: false, message: "Match details can only be changed before the booking ends." });
    }
    const { homeTeam, awayTeam } = match.data;
    const booking = await prisma.facilityBooking.update({ where: { id: current.id }, data: { homeTeam: homeTeam || null, awayTeam: awayTeam || null } });
    return res.json({ success: true, data: booking });
  } catch (error) { return failure(res, error); }
});
// PATCH /:id/cancel: pelanggan batalkan tempahan.
/**
 * ROUTE: PATCH /api/facility-bookings/:id/cancel - pelanggan batalkan tempahan.
 * Hanya tempahan akan datang yang BELUM DIBAYAR. Slot dilepaskan dan halaman bayaran Stripe ditutup.
 * Tempahan yang sudah dibayar perlu menghubungi Office (refund).
 */
facilityBookingsRouter.patch("/:id/cancel", async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  try {
    const booking = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${id.data} FOR UPDATE`;
      const current = await tx.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId! } });
      if (!current) throw new Error("NOT_FOUND");
      if (!(["PENDING", "CONFIRMED"] as string[]).includes(current.status) || current.paymentStatus !== "UNPAID" || current.startsAt <= new Date()) throw new Error("CANNOT_CANCEL");
      await tx.facilityBookingSlot.deleteMany({ where: { bookingId: current.id } });
      return tx.facilityBooking.update({ where: { id: current.id }, data: { status: "CANCELLED" } });
    });
    // Its payment link can no longer be paid.
    if (booking.stripeSessionId) expireCheckoutSessions([booking.stripeSessionId]);
    return res.json({ success: true, data: booking });
  } catch (error) { return failure(res, error); }
});
// --- Route Office: urus padang, penutupan dan tempahan ---
// ROUTE OFFICE: GET /api/admin/facilities - semua padang (termasuk yang tidak aktif).
adminFacilitiesRouter.get("/facilities", async (_req, res) => {
  try { return res.json({ success: true, data: await prisma.facility.findMany({ orderBy: { createdAt: "desc" } }) }); }
  catch (error) { return failure(res, error); }
});
// --- Closures (holidays, company closures, pitch maintenance) ----------------
// closureSchema: peraturan data penutupan (nama, jenis, tarikh mula dan tamat, padang tertentu atau semua padang).
const closureSchema = z.object({
  title: z.string().trim().min(2, "Give the closure a name").max(150),
  kind: z.enum(["HOLIDAY", "CLOSED", "MAINTENANCE"]),
  facilityId: z.number().int().positive().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an end date"),
  note: z.string().trim().max(500).optional().transform(value => value || null),
}).strict()
  .refine(value => value.endDate >= value.startDate, { message: "The end date can't be before the start date", path: ["endDate"] })
  .refine(value => value.kind !== "MAINTENANCE" || value.facilityId !== null, { message: "Choose the pitch that is under maintenance", path: ["facilityId"] });

// activeBookings: syarat mencari tempahan aktif dalam julat tarikh, untuk amaran bila Office menambah penutupan pada hari yang sudah ditempah.
const activeBookings = (startDate: string, endDate: string, facilityId: number | null): Prisma.FacilityBookingWhereInput => ({
  ...(facilityId === null ? {} : { facilityId }),
  startsAt: { gte: bookingDay(startDate), lt: new Date(bookingDay(endDate).getTime() + 86400000) },
  OR: [{ status: "CONFIRMED" }, { status: "PENDING", expiresAt: { gt: new Date() } }],
});

// ROUTE OFFICE: GET /api/admin/facilities/closures - senarai penutupan dan cuti.
adminFacilitiesRouter.get("/facilities/closures", async (_req, res) => {
  try {
    // Upcoming and recent (the last 30 days), so finished ones drop off the list.
    const closures = await closuresBetween(prisma, malaysiaDateKey(-30), "9999-12-31");
    const data = await Promise.all(closures.map(async closure => {
      const json = closureJson(closure);
      return { ...json, affectedBookings: await prisma.facilityBooking.count({ where: activeBookings(json.startDate, json.endDate, json.facilityId) }) };
    }));
    return res.json({ success: true, data });
  } catch (error) { return failure(res, error); }
});
// ROUTE OFFICE: POST /api/admin/facilities/closures - tambah cuti, penutupan syarikat atau penyelenggaraan padang.
adminFacilitiesRouter.post("/facilities/closures", async (req, res) => {
  const data = closureSchema.safeParse(req.body);
  if (!data.success) return res.status(400).json({ success: false, message: data.error.issues[0]?.message });
  try {
    bookingDay(data.data.startDate);
    bookingDay(data.data.endDate);
    if (data.data.facilityId !== null && !await prisma.facility.findUnique({ where: { id: data.data.facilityId } })) throw new Error("NOT_FOUND");
    const closure = await prisma.closure.create({
      data: { ...data.data, startDate: dateValue(data.data.startDate), endDate: dateValue(data.data.endDate) },
      include: { facility: { select: { name: true } } },
    });
    // Bookings already made for those days are kept; the office decides what to do with them.
    const affectedBookings = await prisma.facilityBooking.count({ where: activeBookings(data.data.startDate, data.data.endDate, data.data.facilityId) });
    return res.status(201).json({ success: true, data: { ...closureJson(closure), affectedBookings } });
  } catch (error) { return failure(res, error); }
});
// ROUTE OFFICE: DELETE /api/admin/facilities/closures/:id - buang penutupan.
adminFacilitiesRouter.delete("/facilities/closures/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid closure" });
  try {
    const removed = await prisma.closure.deleteMany({ where: { id: id.data } });
    if (!removed.count) throw new Error("NOT_FOUND");
    return res.json({ success: true, message: "Closure removed" });
  } catch (error) { return failure(res, error); }
});

// ROUTE OFFICE: POST /api/admin/facilities - tambah padang baru (nama, lokasi, kadar sejam, jam buka dan tutup).
adminFacilitiesRouter.post("/facilities", async (req, res) => {
  const data = facilitySchema.safeParse(req.body);
  if (!data.success) return res.status(400).json({ success: false, message: data.error.issues[0]?.message });
  try { return res.status(201).json({ success: true, data: await prisma.facility.create({ data: data.data }) }); }
  catch (error) { return failure(res, error); }
});
// ROUTE OFFICE: PATCH /api/admin/facilities/:id - ubah padang. Tempahan sedia ada mengekalkan harga dan butiran asal.
adminFacilitiesRouter.patch("/facilities/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id), data = facilitySchema.safeParse(req.body);
  if (!id.success || !data.success) return res.status(400).json({ success: false, message: !data.success ? data.error.issues[0]?.message : "Invalid facility ID" });
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facilities WHERE id = ${id.data} FOR UPDATE`;
      if (!await tx.facility.findUnique({ where: { id: id.data } })) throw new Error("NOT_FOUND");
      return tx.facility.update({ where: { id: id.data }, data: data.data });
    });
    return res.json({ success: true, data: result });
  } catch (error) { return failure(res, error); }
});
// ROUTE OFFICE: GET /api/admin/facility-bookings - semua tempahan bersama pelanggan, untuk halaman Facility Bookings.
adminFacilitiesRouter.get("/facility-bookings", async (req, res) => {
  const page = pageSchema.safeParse(req.query.page), status = z.enum(["PENDING", "EXPIRED", "CONFIRMED", "COMPLETED", "CANCELLED"]).optional().safeParse(req.query.status);
  if (!page.success || !status.success) return res.status(400).json({ success: false, message: "Invalid filters" });
  try {
    const where: Prisma.FacilityBookingWhereInput = status.data === "PENDING" ? { status: "PENDING", expiresAt: { gt: new Date() } } : status.data === "EXPIRED" ? { OR: [{ status: "EXPIRED" }, { status: "PENDING", expiresAt: { lte: new Date() } }] } : status.data ? { status: status.data } : {};
    const [total, data] = await prisma.$transaction([prisma.facilityBooking.count({ where }), prisma.facilityBooking.findMany({ where, include: { customer: { select: customerSelect } }, orderBy: [{ startsAt: "desc" }, { id: "desc" }], skip: (page.data - 1) * 10, take: 10 })]);
    return res.json({ success: true, data, pagination: { page: page.data, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
  } catch (error) { return failure(res, error); }
});
// PATCH: Office kemas kini status tempahan.
/**
 * ROUTE OFFICE: PATCH /api/admin/facility-bookings/:id  { action }
 * Empat tindakan, semuanya dalam transaksi dengan tempahan dikunci:
 *   - HIDE_FROM_HOME : jangan paparkan perlawanan ini di laman utama.
 *   - RECORD_REFUND  : tempahan yang dibayar (belum selesai) ditanda REFUNDED + CANCELLED, dan slotnya dilepaskan.
 *                      Wang sebenar dipulangkan di Stripe Dashboard; ini hanya merekodnya.
 *   - CANCEL         : hanya tempahan PENDING/CONFIRMED yang BELUM DIBAYAR; slot dilepaskan dan halaman Stripe ditutup.
 *   - COMPLETE       : tempahan yang dibayar dan masanya sudah tamat ditanda COMPLETED.
 * Tindakan yang tidak sesuai dengan status semasa ditolak (INVALID_TRANSITION).
 * CANCEL dan RECORD_REFUND untuk ADMIN sahaja (melibatkan pembatalan dan wang).
 */
adminFacilitiesRouter.patch("/facility-bookings/:id", async (req: AdminAuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id), action = z.object({ action: z.enum(["CANCEL", "COMPLETE", "RECORD_REFUND", "HIDE_FROM_HOME"]) }).strict().safeParse(req.body);
  if (!id.success || !action.success) return res.status(400).json({ success: false, message: "Invalid booking action" });
  if ((action.data.action === "CANCEL" || action.data.action === "RECORD_REFUND") && req.adminRole !== "ADMIN") {
    return res.status(403).json({ success: false, message: "Only an Admin can cancel a booking or record a refund." });
  }
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${id.data} FOR UPDATE`;
      const booking = await tx.facilityBooking.findUnique({ where: { id: id.data } });
      if (!booking) throw new Error("NOT_FOUND");
      if (action.data.action === "HIDE_FROM_HOME") return tx.facilityBooking.update({ where: { id: booking.id }, data: { showOnHome: false } });
      if (action.data.action === "RECORD_REFUND") {
        if (booking.paymentStatus !== "PAID" || booking.status === "COMPLETED") throw new Error("INVALID_TRANSITION");
        await tx.facilityBookingSlot.deleteMany({ where: { bookingId: booking.id } });
        return tx.facilityBooking.update({ where: { id: booking.id }, data: { paymentStatus: "REFUNDED", status: "CANCELLED" } });
      }
      if (!(["PENDING", "CONFIRMED"] as string[]).includes(booking.status)) throw new Error("INVALID_TRANSITION");
      if (action.data.action === "CANCEL") {
        if (booking.paymentStatus !== "UNPAID") throw new Error("CANNOT_CANCEL");
        await tx.facilityBookingSlot.deleteMany({ where: { bookingId: booking.id } });
        return tx.facilityBooking.update({ where: { id: booking.id }, data: { status: "CANCELLED" } });
      }
      if (action.data.action === "COMPLETE") {
        if (booking.paymentStatus !== "PAID" || booking.endsAt > new Date()) throw new Error("INVALID_TRANSITION");
        return tx.facilityBooking.update({ where: { id: booking.id }, data: { status: "COMPLETED" } });
      }
      throw new Error("INVALID_TRANSITION");
    });
    if (action.data.action === "CANCEL" && result.stripeSessionId) expireCheckoutSessions([result.stripeSessionId]);
    return res.json({ success: true, data: result });
  } catch (error) { return failure(res, error); }
});
