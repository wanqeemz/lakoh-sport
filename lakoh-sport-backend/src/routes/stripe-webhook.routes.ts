// WEBHOOK STRIPE: Stripe memanggil URL ini selepas pelanggan membayar.
// Tandatangan disemak dahulu, kemudian pesanan/tempahan ditanda sebagai dibayar.
import express, { Router } from "express";

import prisma from "../config/prisma";
import { amountInSen, retrieveCheckoutSession, sessionPaid, stripeConfig, verifyWebhookSignature } from "../utils/stripe";
import { recordOrderPayment } from "./order-payments.routes";
import { recordVerifiedBookingPayment } from "./facility-payments.routes";

/**
 * POST /api/payments/stripe/webhook
 * Stripe › Developers › Webhooks: send checkout.session.completed and
 * checkout.session.async_payment_succeeded here, and put the signing secret
 * in STRIPE_WEBHOOK_SECRET. Mounted before express.json(): the signature is
 * checked against the raw body. The session is then fetched again from Stripe,
 * so only Stripe's own record decides what is paid.
 */
export const stripeWebhookRouter = Router();

// Terima body mentah (raw) kerana tandatangan Stripe dikira dari body asal.
/**
 * ROUTE: POST /api/payments/stripe/webhook
 * SIAPA MEMANGGIL: server Stripe (bukan pelayar pelanggan), selepas bayaran selesai.
 * express.raw(): terima badan sebagai bait mentah (Buffer), diperlukan untuk semakan tandatangan.
 */
stripeWebhookRouter.post("/", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
  // Langkah 1: pastikan Stripe dan rahsia webhook sudah ditetapkan di server. Jika tidak, balas 503 (perkhidmatan belum sedia).
  let config: ReturnType<typeof stripeConfig>;
  try {
    config = stripeConfig();
  } catch {
    return res.status(503).json({ received: false });
  }
  if (!config.webhookSecret) return res.status(503).json({ received: false, message: "STRIPE_WEBHOOK_SECRET is not set" });
  // Langkah 2: sahkan tandatangan Stripe. Tandatangan salah = mesej palsu, terus ditolak (400) tanpa menyentuh pangkalan data.
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!verifyWebhookSignature(raw, req.get("stripe-signature"), config.webhookSecret)) return res.status(400).json({ received: false });

  // Langkah 3: baca isi mesej. Hanya dua jenis acara yang penting: bayaran selesai, dan bayaran tertangguh (contoh dompet QR) yang berjaya.
  let event: { type?: string; data?: { object?: { id?: string; object?: string } } };
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ received: false });
  }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return res.json({ received: true });
  // Langkah 4: id sesi mesti dalam bentuk "cs_..."; selain itu abaikan.
  const sessionId = event.data?.object?.id;
  if (typeof sessionId !== "string" || !/^cs_\w+$/.test(sessionId)) return res.json({ received: true });

  try {
    /**
     * Langkah 5: JANGAN percaya isi webhook sepenuhnya. Ambil semula sesi terus dari Stripe dengan kunci rahsia,
     * supaya hanya rekod Stripe sendiri yang menentukan status bayaran.
     */
    const session = await retrieveCheckoutSession(sessionId);
    const kind = session.metadata?.kind;
    /**
     * Langkah 6 (pesanan): cari bayaran kita melalui id sesi, sahkan dengan sessionPaid() bahawa jumlah, mata wang
     * dan pesanan semuanya sepadan, kemudian rekodkan pesanan sebagai DIBAYAR (invois, email, notifikasi).
     */
    if (kind === "order") {
      const payment = await prisma.payment.findUnique({ where: { stripeSessionId: sessionId } });
      if (payment && sessionPaid(session, { kind: "order", id: payment.orderId, amountSen: amountInSen(payment.amount) })) {
        await recordOrderPayment(payment.id, payment.orderId, session);
      }
    // Langkah 6 (tempahan padang): sama, tetapi untuk tempahan. Slot terus disahkan untuk pasukan itu.
    } else if (kind === "booking") {
      const booking = await prisma.facilityBooking.findUnique({ where: { stripeSessionId: sessionId } });
      if (booking && sessionPaid(session, { kind: "booking", id: booking.id, amountSen: amountInSen(booking.total) })) {
        await recordVerifiedBookingPayment(booking, session);
      }
    }
    return res.json({ received: true });
  } catch (error) {
    // Jika ada ralat, balas 500. Stripe akan cuba hantar semula kemudian, jadi tiada bayaran terlepas.
    // Stripe retries on errors.
    console.error("Stripe webhook failed:", error instanceof Error ? error.message : error);
    return res.status(500).json({ received: false });
  }
});
