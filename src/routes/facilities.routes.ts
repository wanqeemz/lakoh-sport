import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { facilitySchema, bookingSchema, idSchema, pageSchema, bookingDay, bookingWindow, BOOKING_DAYS_AHEAD } from "../utils/booking";
import { cancelBillplzBills } from "../utils/billplz";

export const facilitiesRouter = Router();
export const facilityBookingsRouter = Router();
export const adminFacilitiesRouter = Router();
adminFacilitiesRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));
async function expireHolds(tx: Prisma.TransactionClient, facilityId: number) {
  const now = new Date();
  await tx.facilityBookingSlot.deleteMany({ where: { facilityId, booking: { status: "PENDING", expiresAt: { lte: now } } } });
  await tx.facilityBooking.updateMany({ where: { facilityId, status: "PENDING", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
}
const customerSelect = { id: true, name: true, email: true, phone: true } as const;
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

facilitiesRouter.get("/", async (_req, res) => {
  try { return res.json({ success: true, data: await prisma.facility.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }) }); }
  catch (error) { return failure(res, error); }
});
facilitiesRouter.get("/:id/availability", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success || typeof req.query.date !== "string") return res.status(400).json({ success: false, message: "Invalid facility or date" });
  try {
    const day = bookingDay(req.query.date);
    const end = new Date(day.getTime() + 86400000);
    if (end < new Date() || day.getTime() > Date.now() + BOOKING_DAYS_AHEAD * 86400000) throw new Error("INVALID_BOOKING_TIME");
    const facility = await prisma.facility.findFirst({ where: { id: id.data, isActive: true } });
    if (!facility) throw new Error("NOT_FOUND");
    const slots = await prisma.facilityBookingSlot.findMany({ where: { facilityId: id.data, startsAt: { gte: day, lt: end }, booking: { OR: [{ status: "CONFIRMED" }, { status: "COMPLETED" }, { status: "PENDING", expiresAt: { gt: new Date() } }] } }, select: { startsAt: true } });
    return res.json({ success: true, data: { facility, slots: Array.from({ length: facility.closesAt - facility.opensAt }, (_, index) => {
      const hour = facility.opensAt + index;
      const startsAt = new Date(day.getTime() + hour * 3600000);
      return { hour, available: startsAt.getTime() > Date.now() && !slots.some(slot => slot.startsAt.getTime() === startsAt.getTime()) };
    }) } });
  } catch (error) { return failure(res, error); }
});
facilityBookingsRouter.use(authenticate);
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
      const existing = await tx.facilityBookingSlot.count({ where: { facilityId: facility.id, startsAt: { gte: window.startsAt, lt: window.endsAt } } });
      if (existing) throw new Error("SLOT_TAKEN");
      return tx.facilityBooking.create({ data: {
        reference: `FB-${randomUUID().toUpperCase()}`, customerId: req.customerId!, facilityId: facility.id,
        facilityName: facility.name, location: facility.location, startsAt: window.startsAt, endsAt: window.endsAt,
        expiresAt: new Date(Date.now() + 15 * 60000), total: facility.hourlyRate.mul(input.hours), notes: input.notes || null,
        slots: { create: window.slots.map(slot => ({ ...slot, facilityId: facility.id })) },
      } });
    });
    return res.status(201).json({ success: true, data: booking });
  } catch (error) { return failure(res, error); }
});
facilityBookingsRouter.get("/", async (req: AuthRequest, res) => {
  const page = pageSchema.safeParse(req.query.page);
  if (!page.success) return res.status(400).json({ success: false, message: "Invalid page" });
  try {
    const where = { customerId: req.customerId! };
    const [total, data] = await prisma.$transaction([prisma.facilityBooking.count({ where }), prisma.facilityBooking.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page.data - 1) * 10, take: 10 })]);
    return res.json({ success: true, data, pagination: { page: page.data, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
  } catch (error) { return failure(res, error); }
});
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
    if (booking.billplzBillId) cancelBillplzBills([booking.billplzBillId]);
    return res.json({ success: true, data: booking });
  } catch (error) { return failure(res, error); }
});
adminFacilitiesRouter.get("/facilities", async (_req, res) => {
  try { return res.json({ success: true, data: await prisma.facility.findMany({ orderBy: { createdAt: "desc" } }) }); }
  catch (error) { return failure(res, error); }
});
adminFacilitiesRouter.post("/facilities", async (req, res) => {
  const data = facilitySchema.safeParse(req.body);
  if (!data.success) return res.status(400).json({ success: false, message: data.error.issues[0]?.message });
  try { return res.status(201).json({ success: true, data: await prisma.facility.create({ data: data.data }) }); }
  catch (error) { return failure(res, error); }
});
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
adminFacilitiesRouter.get("/facility-bookings", async (req, res) => {
  const page = pageSchema.safeParse(req.query.page), status = z.enum(["PENDING", "EXPIRED", "CONFIRMED", "COMPLETED", "CANCELLED"]).optional().safeParse(req.query.status);
  if (!page.success || !status.success) return res.status(400).json({ success: false, message: "Invalid filters" });
  try {
    const where: Prisma.FacilityBookingWhereInput = status.data === "PENDING" ? { status: "PENDING", expiresAt: { gt: new Date() } } : status.data === "EXPIRED" ? { OR: [{ status: "EXPIRED" }, { status: "PENDING", expiresAt: { lte: new Date() } }] } : status.data ? { status: status.data } : {};
    const [total, data] = await prisma.$transaction([prisma.facilityBooking.count({ where }), prisma.facilityBooking.findMany({ where, include: { customer: { select: customerSelect } }, orderBy: [{ startsAt: "desc" }, { id: "desc" }], skip: (page.data - 1) * 10, take: 10 })]);
    return res.json({ success: true, data, pagination: { page: page.data, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
  } catch (error) { return failure(res, error); }
});
adminFacilitiesRouter.patch("/facility-bookings/:id", async (req: AdminAuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id), action = z.object({ action: z.enum(["CANCEL", "COMPLETE", "RECORD_REFUND"]) }).strict().safeParse(req.body);
  if (!id.success || !action.success) return res.status(400).json({ success: false, message: "Invalid booking action" });
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${id.data} FOR UPDATE`;
      const booking = await tx.facilityBooking.findUnique({ where: { id: id.data } });
      if (!booking) throw new Error("NOT_FOUND");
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
    if (action.data.action === "CANCEL" && result.billplzBillId) cancelBillplzBills([result.billplzBillId]);
    return res.json({ success: true, data: result });
  } catch (error) { return failure(res, error); }
});
