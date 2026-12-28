// ROUTE BAYARAN TEMPAHAN PADANG melalui Stripe.
import { Router } from "express";
import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import {
  StripeConfigurationError,
  amountInSen,
  chosenMethods,
  createCheckoutSession,
  expireCheckoutSession,
  expireCheckoutSessions,
  retrieveCheckoutSession,
  sameMethods,
  sessionMethod,
  sessionPaid,
  type CheckoutSession,
} from "../utils/stripe";
import { idSchema } from "../utils/booking";
import { notifyAdmins, notifyCustomer } from "../services/notifications";

// bookingTime: format masa tempahan dalam waktu Malaysia untuk mesej, contoh "Sat, 19 Dec, 8:00 pm".
const bookingTime = (date: Date) =>
  new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(date);

/** Bell (and email) once a booking is paid and confirmed. Never throws. */
// Maklumkan pelanggan dan Office bahawa tempahan telah disahkan.
/**
 * FUNGSI: notifyBookingConfirmed
 * APA: Selepas tempahan dibayar dan disahkan, hantar notifikasi (loceng + email) kepada pelanggan, dan notifikasi kepada Office.
 * dedupeKey: kunci unik supaya notifikasi yang sama tidak dihantar dua kali.
 * Tidak membaling ralat: kegagalan notifikasi tidak boleh membatalkan bayaran.
 */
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
// facilityPaymentsRouter: route bayaran tempahan padang, dipasang di /api.
export const facilityPaymentsRouter = Router();

/** Record a booking payment from a Stripe session already checked with sessionPaid(). */
// Rekod bayaran tempahan selepas disahkan oleh Stripe.
/**
 * FUNGSI: recordVerifiedBookingPayment
 * APA: Tandakan tempahan sebagai DIBAYAR dan sahkan slotnya, selepas Stripe mengesahkan bayaran.
 * INPUT: booking (id dan padang) dan session (sudah disahkan oleh sessionPaid()).
 * LANGKAH (dalam transaksi):
 *   1. Kunci padang DAN tempahan, dalam susunan yang sama seperti semasa tempahan dibuat (mengelak "deadlock").
 *   2. Sudah dibayar atau direfund -> tiada apa dibuat (selamat dipanggil dua kali).
 *   3. Sah jika masih PENDING, masa tahanan 15 minit belum tamat, dan perlawanan belum bermula.
 *   4. KES KHAS: pelanggan membayar SEJURUS selepas tahanan tamat. Jika jam itu belum diambil orang lain,
 *      slot dicipta semula dan tempahan tetap disahkan.
 *   5. Jika tidak sah (slot sudah diambil orang lain), wang tetap direkod tetapi slot dilepaskan,
 *      supaya Office boleh membuat refund.
 *   6. Kemas kini: paymentStatus PAID dan status CONFIRMED (atau kekal batal/tamat).
 * SELEPAS: notifikasi "tempahan disahkan".
 */
export async function recordVerifiedBookingPayment(booking: { id: number; facilityId: number }, session: CheckoutSession) {
      let recorded = false;
      await prisma.$transaction(async tx => {
        // Match facility booking creation's lock order, then re-check the hold.
        await tx.$queryRaw`SELECT id FROM facilities WHERE id = ${booking.facilityId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${booking.id} FOR UPDATE`;
        const current = await tx.facilityBooking.findUniqueOrThrow({ where: { id: booking.id } });
        if (current.paymentStatus === "PAID" || current.paymentStatus === "REFUNDED") return;
        recorded = true;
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
        await tx.facilityBooking.update({ where: { id: current.id }, data: { paymentStatus: "PAID", paymentMethod: sessionMethod(session), status: valid ? "CONFIRMED" : current.status === "CANCELLED" ? "CANCELLED" : "EXPIRED" } });
      });
      if (recorded) void notifyBookingConfirmed(booking.id);
}

/**
 * Release unpaid holds that have run out (every minute): free their slots and
 * close their Stripe payment pages, so nobody pays for a time they no longer hold.
 */
// Batalkan tempahan yang tidak dibayar dalam masa (dijalankan setiap minit dari server.ts).
/**
 * FUNGSI: expireUnpaidBookings
 * APA: Lepaskan tempahan yang ditahan tetapi TIDAK DIBAYAR dalam 15 minit. Dijalankan setiap minit dari server.ts.
 * LANGKAH:
 *   1. Cari sehingga 200 tempahan PENDING + UNPAID yang masa tahanannya sudah tamat.
 *   2. Dalam satu transaksi: tandakan EXPIRED (hanya jika masih belum dibayar, kerana bayaran mungkin baru tiba),
 *      kemudian padam slotnya supaya jam itu kosong semula untuk orang lain.
 *   3. Tutup halaman bayaran Stripe tempahan itu, supaya tiada sesiapa membayar untuk jam yang sudah dilepaskan.
 */
export async function expireUnpaidBookings() {
  const now = new Date();
  const expired = await prisma.facilityBooking.findMany({
    where: { status: "PENDING", paymentStatus: "UNPAID", expiresAt: { lte: now } },
    select: { id: true, stripeSessionId: true },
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
  expireCheckoutSessions(expired.flatMap((booking) => (booking.stripeSessionId ? [booking.stripeSessionId] : [])));
}

// AWAITING: mesej apabila tempahan tidak lagi menunggu bayaran (sudah dibayar, dibatalkan atau tamat).
const AWAITING = "This booking is no longer awaiting payment. Please check My Bookings.";

// Customer: open (or reuse) the Stripe payment page for a held booking.
// Body { method: "card" | "grabpay" | … } limits the page to that one method.
// POST: cipta halaman bayaran Stripe untuk satu tempahan.
/**
 * ROUTE: POST /api/facility-bookings/:id/payments/stripe  (MULA BAYAR TEMPAHAN)
 * SIAPA: pemilik tempahan.
 * SYARAT: tempahan PENDING, UNPAID, masa tahanan belum tamat, dan perlawanan belum bermula.
 * CARA: sama seperti bayaran pesanan. Guna semula halaman Stripe yang masih terbuka dengan kaedah yang sama;
 *   jika tidak, cipta halaman baru. Halaman Stripe paling pendek 30 minit, tetapi ia ditutup lebih awal
 *   oleh expireUnpaidBookings bila tahanan 15 minit tamat.
 * OUTPUT: { paymentUrl }.
 */
facilityPaymentsRouter.post("/facility-bookings/:id/payments/stripe", authenticate, async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid booking ID" });
  // Kaedah yang dipilih pelanggan (kad atau QR).
  const methods = chosenMethods(req.body?.method);
  try {
    const paymentUrl = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM facility_bookings WHERE id = ${id.data} FOR UPDATE`;
        const current = await tx.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId! }, include: { customer: { select: { email: true } } } });
        if (!current) throw new Error("Booking not found");
        if (current.status !== "PENDING" || current.paymentStatus !== "UNPAID" || current.expiresAt <= new Date() || current.startsAt <= new Date()) throw new Error(AWAITING);
        const amountSen = amountInSen(current.total);
        if (current.stripeSessionId) {
          const session = await retrieveCheckoutSession(current.stripeSessionId);
          if (sessionPaid(session, { kind: "booking", id: current.id, amountSen })) throw Object.assign(new Error("PAID_NOW"), { session, booking: current });
          if (session.status === "open" && sameMethods(session, methods) && session.url) return session.url;
          // Another payment method was chosen: close the old page before opening a new one.
          if (session.status === "open") await expireCheckoutSession(session.id);
        }
        const minutesLeft = Math.ceil((current.expiresAt.getTime() - Date.now()) / 60000);
        const session = await createCheckoutSession({
          kind: "booking",
          id: current.id,
          reference: current.reference,
          description: `Football booking ${current.reference}`,
          amountSen,
          email: current.customer.email,
          successPath: `/profile/bookings?returned=1&bookingId=${current.id}`,
          cancelPath: `/profile/bookings?cancelled=1&bookingId=${current.id}`,
          // Stripe's shortest is 30 minutes; the page is closed early when the hold ends.
          expiresInMinutes: minutesLeft,
          methods,
        });
        await tx.facilityBooking.update({ where: { id: current.id }, data: { stripeSessionId: session.id, paymentUrl: session.url } });
        return session.url!;
      },
      { maxWait: 5000, timeout: 40000 }
    );
    return res.json({ success: true, data: { paymentUrl } });
  } catch (error) {
    if (error instanceof Error && error.message === "PAID_NOW") {
      const { session, booking } = error as Error & { session: CheckoutSession; booking: { id: number; facilityId: number } };
      await recordVerifiedBookingPayment(booking, session);
      return res.status(409).json({ success: false, message: "This booking has already been paid. Please check My Bookings." });
    }
    if (error instanceof StripeConfigurationError) return res.status(503).json({ success: false, message: error.message });
    const message = error instanceof Error ? error.message : "";
    if (message === "Booking not found") return res.status(404).json({ success: false, message });
    if (message === AWAITING) return res.status(409).json({ success: false, message });
    console.error("Stripe checkout for booking failed:", message);
    return res.status(503).json({ success: false, message: "Unable to start the payment. Please try again." });
  }
});

// Customer: check with Stripe after coming back. Never trusts paid flags from the browser.
// POST /verify: semak dengan Stripe sama ada tempahan sudah dibayar.
/**
 * ROUTE: POST /api/facility-bookings/:id/payments/stripe/verify  (SEMAK SELEPAS KEMBALI)
 * Tanya Stripe terus tentang sesi tempahan; jika sessionPaid() benar, rekod bayaran. Tidak pernah mempercayai
 * tanda "dibayar" dari pelayar. OUTPUT: tempahan terkini.
 */
facilityPaymentsRouter.post("/facility-bookings/:id/payments/stripe/verify", authenticate, async (req: AuthRequest, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ success: false, message: "Invalid request" });
  try {
    const booking = await prisma.facilityBooking.findFirst({ where: { id: id.data, customerId: req.customerId! } });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!booking.stripeSessionId) return res.status(404).json({ success: false, message: "No online payment exists for this booking" });
    if (booking.paymentStatus !== "PAID" && booking.paymentStatus !== "REFUNDED") {
      const session = await retrieveCheckoutSession(booking.stripeSessionId);
      if (sessionPaid(session, { kind: "booking", id: booking.id, amountSen: amountInSen(booking.total) })) await recordVerifiedBookingPayment(booking, session);
    }
    const current = await prisma.facilityBooking.findUniqueOrThrow({ where: { id: booking.id } });
    return res.json({ success: true, data: current });
  } catch (error) {
    if (error instanceof StripeConfigurationError) return res.status(503).json({ success: false, message: error.message });
    return res.status(502).json({ success: false, message: "Unable to check the payment with Stripe. Please try again." });
  }
});
