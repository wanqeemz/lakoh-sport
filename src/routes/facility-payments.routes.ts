import { Router } from "express";
import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { billplzConfig, verifyBillplzSignature, amountInSen, cancelBillplzBills } from "../utils/billplz";
import { idSchema } from "../utils/booking";
import { notifyAdmins, notifyCustomer } from "../services/notifications";

const bookingTime = (date: Date) =>
  new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(date);

/** Bell (and email) once a booking is paid and confirmed. Never throws. */
async function notifyBookingConfirmed(bookingId: number) {
  try {
    const booking = await prisma.facilityBooking.findUnique({ where: { id: bookingId }, include: { customer: { select: { name: true } } } });
    if (!booking || booking.status !== "CONFIRMED" || booking.paymentStatus !== "PAID") return;
    const when = bookingTime(booking.startsAt);
    await notifyCustomer(
      booking.customerId,
      {
        type: "BOOKING_CONFIRMED",
        title: `Booking confirmed · ${booking.facilityName}`,
        body: `Your booking ${booking.reference} for ${when} is confirmed. See you at ${booking.location}!`,
        link: "/profile/bookings",
        dedupeKey: `booking:${booking.id}:paid`,
      },
      { email: true }
    );
    await notifyAdmins({
      type: "BOOKING_PAID",
      title: `New booking · ${booking.facilityName}`,
      body: `${booking.customer.name} paid RM ${booking.total.toFixed(2)} for ${when} (${booking.reference}).`,
      link: "/office/facility-bookings",
      dedupeKey: `booking:${booking.id}:paid`,
    });
  } catch (error) {
    console.error(`Booking notification for ${bookingId} failed:`, error);
  }
}
export const facilityPaymentsRouter = Router();

async function recordVerifiedBookingPayment(booking: { id: number; facilityId: number }) {
      await prisma.$transaction(async tx => {
        // Match facility booking creation's lock order, then re-check the hold.
        await tx.$queryRaw`SELECT id FROM facilities WHERE id = ${booking.facilityId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${booking.id} FOR UPDATE`;
        const current = await tx.facilityBooking.findUniqueOrThrow({ where: { id: booking.id } });
        if (current.paymentStatus === "PAID" || current.paymentStatus === "REFUNDED") return;
        const now = new Date();
        let valid = current.status === "PENDING" && current.expiresAt > now && current.startsAt > now;
        // Paid just after the hold ran out: still confirm it if nobody has taken the time since.
        if (!valid && (current.status === "PENDING" || current.status === "EXPIRED") && current.startsAt > now) {
          const hours = Math.round((current.endsAt.getTime() - current.startsAt.getTime()) / 3600000);
          const times = Array.from({ length: hours }, (_, hour) => new Date(current.startsAt.getTime() + hour * 3600000));
          const taken = await tx.facilityBookingSlot.count({
            where: { facilityId: current.facilityId, startsAt: { in: times }, bookingId: { not: current.id } },
          });
          if (!taken) {
            await tx.facilityBookingSlot.deleteMany({ where: { bookingId: current.id } });
            await tx.facilityBookingSlot.createMany({ data: times.map((startsAt) => ({ facilityId: current.facilityId, bookingId: current.id, startsAt })) });
            valid = true;
          }
        }
        // Otherwise the money is recorded against a cancelled/expired booking for the office to refund.
        if (!valid) await tx.facilityBookingSlot.deleteMany({ where: { bookingId: current.id } });
        await tx.facilityBooking.update({ where: { id: current.id }, data: { paymentStatus: "PAID", status: valid ? "CONFIRMED" : current.status === "CANCELLED" ? "CANCELLED" : "EXPIRED" } });
      });
      void notifyBookingConfirmed(booking.id);
}

/**
 * Release unpaid holds that have run out (every minute): free their slots and
 * delete their Billplz bills, so nobody pays for a time they no longer hold.
 */
export async function expireUnpaidBookings() {
  const now = new Date();
  const expired = await prisma.facilityBooking.findMany({
    where: { status: "PENDING", paymentStatus: "UNPAID", expiresAt: { lte: now } },
    select: { id: true, billplzBillId: true },
    take: 200,
  });
  if (!expired.length) return;
  const ids = expired.map((booking) => booking.id);
  // Expire first (only if still unpaid: a payment may have just arrived), then free
  // the slots of the bookings that really expired.
  await prisma.$transaction([
    prisma.facilityBooking.updateMany({ where: { id: { in: ids }, status: "PENDING", paymentStatus: "UNPAID" }, data: { status: "EXPIRED" } }),
    prisma.facilityBookingSlot.deleteMany({ where: { bookingId: { in: ids }, booking: { status: "EXPIRED", paymentStatus: "UNPAID" } } }),
  ]);
  cancelBillplzBills(expired.flatMap((booking) => (booking.billplzBillId ? [booking.billplzBillId] : [])));
}

facilityPaymentsRouter.post("/facility-bookings/:id/payments/billplz", authenticate, async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  try {
    const config = billplzConfig();
    const booking = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${id.data} FOR UPDATE`;
      const current = await tx.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId! }, include: { customer: { select: { name: true, email: true } } } });
      if (!current) throw new Error("Booking not found");
      if (current.status !== "PENDING" || current.paymentStatus !== "UNPAID" || current.expiresAt <= new Date() || current.startsAt <= new Date()) throw new Error("This booking is no longer awaiting payment. Please check My Bookings.");
      if (current.paymentUrl) return current;
      const response = await fetch(`${config.origin}/api/v3/bills`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ collection_id: config.collectionId, name: current.customer.name, email: current.customer.email, amount: String(amountInSen(current.total)), description: `Football booking ${current.reference}`, callback_url: `${config.backendUrl}/api/facility-payments/billplz/callback`, redirect_url: `${config.backendUrl}/api/facility-payments/billplz/redirect` }), signal: AbortSignal.timeout(10000) });
      const bill = await response.json();
      if (!response.ok || typeof bill.id !== "string" || !/^[\w-]+$/.test(bill.id) || typeof bill.url !== "string") throw new Error("Billplz could not create a payment. Please try again.");
      const url = new URL(bill.url);
      if (url.origin !== "https://www.billplz-sandbox.com" || url.pathname !== `/bills/${bill.id}`) throw new Error("Invalid payment response");
      return tx.facilityBooking.update({ where: { id: current.id }, data: { billplzBillId: bill.id, paymentUrl: bill.url } });
    }, { timeout: 15000 });
    return res.json({ success: true, data: { paymentUrl: booking.paymentUrl } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to start payment";
    const safe = ["Booking not found", "This booking is no longer awaiting payment. Please check My Bookings.", "Billplz could not create a payment. Please try again."];
    return res.status(message === "Booking not found" ? 404 : 409).json({ success: false, message: safe.includes(message) ? message : "Unable to start Billplz Sandbox payment. Check the payment settings and public backend URL." });
  }
});
facilityPaymentsRouter.post("/facility-payments/billplz/callback", async (req, res) => {
  try {
    const config = billplzConfig();
    const values = req.body;
    if (!values || typeof values !== "object" || !verifyBillplzSignature(values, config.signatureKey) || typeof values.id !== "string" || values.collection_id !== config.collectionId) return res.status(400).json({ success: false, message: "Invalid callback" });
    const existing = await prisma.facilityBooking.findUnique({ where: { billplzBillId: values.id } });
    if (!existing) return res.status(404).json({ success: false, message: "Booking bill not found" });
    if (String(values.amount) !== String(amountInSen(existing.total))) return res.status(400).json({ success: false, message: "Amount mismatch" });
    if (String(values.paid) === "true") {
      if (String(values.paid_amount) !== String(amountInSen(existing.total))) return res.status(400).json({ success: false, message: "Paid amount mismatch" });
      await recordVerifiedBookingPayment(existing);
    }
    return res.json({ success: true });
  } catch { return res.status(500).json({ success: false, message: "Unable to process booking payment" }); }
});
facilityPaymentsRouter.get("/facility-payments/billplz/redirect", async (req, res) => {
  try {
    const config = billplzConfig();
    const query = new URL(req.originalUrl, "http://localhost").searchParams;
    const values: Record<string, unknown> = {};
    for (const [name, value] of query) {
      const match = /^billplz\[([a-z_]+)\]$/.exec(name);
      if (!match?.[1] || Object.prototype.hasOwnProperty.call(values, match[1])) return res.status(400).send("Invalid redirect");
      values[match[1]] = value;
    }
    if (!verifyBillplzSignature(values, config.signatureKey, "billplz") || typeof values.id !== "string") return res.status(400).send("Invalid payment signature");
    const booking = await prisma.facilityBooking.findUnique({ where: { billplzBillId: values.id }, select: { id: true } });
    if (!booking) return res.status(404).send("Booking not found");
    return res.redirect(303, `${config.frontendUrl}/profile/bookings?returned=1&bookingId=${booking.id}`);
  } catch { return res.status(500).send("Unable to return. Please check My Bookings."); }
});

// Authenticated reconciliation, matching the jersey payment flow. Never trust client paid flags.
facilityPaymentsRouter.post("/facility-bookings/:id/payments/billplz/verify", authenticate, async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success || typeof req.customerId !== "number") return res.status(400).json({ success: false, message: "Invalid request" });
  try {
    const booking = await prisma.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId } });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!booking.billplzBillId) return res.status(404).json({ success: false, message: "No Billplz payment exists for this booking" });
    if (booking.paymentStatus !== "PAID" && booking.paymentStatus !== "REFUNDED") {
      const config = billplzConfig();
      const response = await fetch(`${config.origin}/api/v3/bills/${encodeURIComponent(booking.billplzBillId)}`, {
        headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:`).toString("base64")}` }, signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return res.status(502).json({ success: false, message: "Unable to verify payment with Billplz. Please try again." });
      const bill = await response.json();
      const expected = amountInSen(booking.total);
      if (bill.id !== booking.billplzBillId || bill.collection_id !== config.collectionId || Number(bill.amount) !== expected) return res.status(400).json({ success: false, message: "Payment verification mismatch" });
      if (bill.paid === true && bill.state === "paid") {
        if (Number(bill.paid_amount) !== expected) return res.status(400).json({ success: false, message: "Paid amount mismatch" });
        await recordVerifiedBookingPayment(booking);
      }
    }
    const current = await prisma.facilityBooking.findUniqueOrThrow({ where: { id: booking.id } });
    return res.json({ success: true, data: current });
  } catch { return res.status(502).json({ success: false, message: "Unable to verify Billplz payment. Please try again." }); }
});
