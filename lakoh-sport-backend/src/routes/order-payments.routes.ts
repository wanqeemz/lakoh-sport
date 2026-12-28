// ROUTE BAYARAN PESANAN melalui Stripe Checkout.
import { Router } from "express";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { afterOrderPaid } from "../services/order-notifications";
import { notifyAdmins } from "../services/notifications";
import {
  StripeConfigurationError,
  amountInSen,
  chosenMethods,
  createCheckoutSession,
  expireCheckoutSession,
  retrieveCheckoutSession,
  sameMethods,
  sessionMethod,
  sessionPaid,
  stripePublicStatus,
  type CheckoutSession,
} from "../utils/stripe";

/**
 * Online payment for shop / custom jersey orders with Stripe Checkout.
 *   GET  /api/payments/stripe/config            (public: ready, test mode, methods)
 *   POST /api/orders/:id/payments/stripe        (customer: open or reuse the payment page;
 *                                                body { method: "card" | "grabpay" | … } limits it to one method)
 *   POST /api/orders/:id/payments/stripe/verify (customer: check with Stripe after returning)
 * The webhook (stripe-webhook.routes.ts) records payments too, whichever comes first.
 */

// orderPaymentsRouter: route bayaran pesanan, dipasang di /api dalam server.ts.
export const orderPaymentsRouter = Router();

// GET: tetapan Stripe yang boleh dilihat oleh frontend (tiada rahsia).
/**
 * ROUTE: GET /api/payments/stripe/config  (AWAM)
 * APA: Beritahu laman web sama ada Stripe sudah sedia, sama ada mod ujian, dan kaedah bayaran yang ada.
 * Tiada rahsia dihantar (lihat stripePublicStatus dalam utils/stripe.ts).
 */
orderPaymentsRouter.get("/payments/stripe/config", (_req, res) => {
  res.json({ success: true, data: stripePublicStatus() });
});

/**
 * Mark an order paid from a Stripe session that has been checked with
 * sessionPaid(). Only an open (UNPAID) payment record can pay the order: a
 * record retired after the customer edited the order (FAILED) carries an
 * outdated amount. Returns true when this call recorded the payment.
 */
// Rekod bayaran pesanan selepas Stripe mengesahkan bayaran.
/**
 * FUNGSI: recordOrderPayment
 * APA: Tandakan pesanan sebagai DIBAYAR, selepas Stripe mengesahkan bayaran (dipanggil oleh webhook ATAU semakan /verify,
 *   yang mana dahulu).
 * INPUT: paymentId (rekod bayaran kita), orderId, session (sesi Stripe yang SUDAH disahkan oleh sessionPaid()).
 * OUTPUT: true jika panggilan INI yang merekod bayaran; false jika sudah direkod sebelum ini.
 * LANGKAH (dalam transaksi, pesanan dikunci):
 *   1. Hanya rekod yang masih UNPAID boleh diterima. Jika FAILED (bil lama yang dibatalkan kerana jumlah berubah),
 *      bayaran itu dicatat untuk semakan refund, tetapi tidak menandakan pesanan dibayar.
 *   2. Rekod bayaran -> PAID, simpan masa dan kaedah (kad/GrabPay).
 *   3. Pesanan -> paymentStatus PAID (kecuali jika sudah direfund).
 * KENAPA SELAMAT DIPANGGIL DUA KALI: webhook dan /verify mungkin tiba serentak. Kunci dan semakan UNPAID memastikan
 *   hanya satu yang merekod, dan email/invois (afterOrderPaid) hanya dihantar sekali.
 */
export async function recordOrderPayment(paymentId: number, orderId: number, session: CheckoutSession) {
  let retired = false;
  const recorded = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
    const current = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (current.status !== "UNPAID") {
      if (current.status === "FAILED") retired = true;
      return false;
    }
    await tx.payment.update({ where: { id: paymentId }, data: { status: "PAID", paidAt: new Date(), method: sessionMethod(session) } });
    // Keep fulfilment / cancellation as it is (late payments included); never undo a refund.
    await tx.order.updateMany({ where: { id: orderId, paymentStatus: { not: "REFUNDED" } }, data: { paymentStatus: "PAID" } });
    return true;
  });
  if (recorded) void afterOrderPaid(orderId);
  // Money arrived on a bill that was already closed (order cancelled or its total changed): the office must refund it.
  // Wang masuk untuk bil yang sudah ditutup (pesanan dibatalkan atau jumlahnya berubah): beritahu Office supaya direfund.
  if (retired) {
    console.warn(`Stripe payment for retired record ${paymentId} (order ${orderId}) needs a refund check`);
    void notifyAdmins({
      type: "PAYMENT_NEEDS_REFUND",
      title: `Refund needed · order #${orderId}`,
      body: "A customer paid a bill that was already closed (the order was cancelled or its total changed). Check it in Stripe and refund it.",
      link: `/office/orders/${orderId}`,
      dedupeKey: `payment:${paymentId}:retired`,
    });
  }
  return recorded;
}

// orderId: tukar parameter URL kepada id nombor yang sah (integer positif), atau null jika tidak sah.
const orderId = (value: unknown) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

// POST: cipta halaman bayaran Stripe untuk satu pesanan dan pulangkan URLnya.
/**
 * ROUTE: POST /api/orders/:id/payments/stripe  (MULA BAYAR)
 * SIAPA: pemilik pesanan.
 * INPUT: { method } pilihan pelanggan, contoh "card" atau "grabpay".
 * OUTPUT: { paymentUrl } iaitu alamat halaman Stripe. Pelayar terus membawa pelanggan ke sana.
 * LANGKAH (dalam transaksi, pesanan dikunci supaya beberapa tab tidak mencipta beberapa halaman bayaran):
 *   1. Pesanan mesti wujud, tidak dibatalkan atau direfund, dan belum dibayar.
 *   2. Jika sudah ada halaman bayaran lama:
 *      - sebenarnya sudah dibayar -> rekod bayaran dan beritahu "sudah dibayar";
 *      - masih terbuka, jumlah dan kaedah sama -> guna semula halaman itu;
 *      - selain itu -> tutup halaman lama dan tandakan rekodnya FAILED.
 *   3. Cipta halaman Stripe baru (sah 23 jam) dan simpan rekod Payment (UNPAID) bersama id sesi.
 * RALAT: tiada tetapan Stripe -> 503; pesanan tiada -> 404; sudah dibayar -> 409.
 */
orderPaymentsRouter.post("/orders/:id/payments/stripe", authenticate, async (req: AuthRequest, res) => {
  const id = orderId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid order ID" });
  const customerId = req.customerId!;
  // Kaedah yang dipilih pelanggan (kad atau QR).
  const methods = chosenMethods(req.body?.method);
  try {
    const paymentUrl = await prisma.$transaction(
      async (tx) => {
        // One payment page per order, even with several tabs open.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
        const order = await tx.order.findFirst({ where: { id, customerId }, include: { customer: { select: { email: true } } } });
        if (!order) throw new Error("ORDER_NOT_FOUND");
        if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") throw new Error("ORDER_UNAVAILABLE");
        if (order.paymentStatus === "PAID") throw new Error("ALREADY_PAID");
        const amountSen = amountInSen(order.total);

        const existing = await tx.payment.findFirst({
          where: { orderId: id, provider: "STRIPE", status: "UNPAID", stripeSessionId: { not: null } },
          orderBy: { createdAt: "desc" },
        });
        if (existing?.stripeSessionId) {
          const session = await retrieveCheckoutSession(existing.stripeSessionId);
          if (sessionPaid(session, { kind: "order", id, amountSen })) throw Object.assign(new Error("PAID_NOW"), { payment: existing, session });
          if (session.status === "open" && existing.amount.equals(order.total) && sameMethods(session, methods) && session.url) return session.url;
          // Closed, outdated or another payment method: retire it and open a new one.
          if (session.status === "open") await expireCheckoutSession(session.id);
          if (session.status !== "complete") await tx.payment.update({ where: { id: existing.id }, data: { status: "FAILED" } });
        }

        const session = await createCheckoutSession({
          kind: "order",
          id,
          reference: order.orderNumber,
          description: `Lakoh Sport order ${order.orderNumber}`,
          amountSen,
          email: order.customer.email,
          successPath: `/payment/${id}?returned=1`,
          cancelPath: `/payment/${id}?cancelled=1`,
          expiresInMinutes: 23 * 60,
          methods,
        });
        await tx.payment.create({
          data: { orderId: id, provider: "STRIPE", stripeSessionId: session.id, paymentUrl: session.url, amount: order.total, status: "UNPAID" },
        });
        return session.url!;
      },
      { maxWait: 5000, timeout: 40000 }
    );
    return res.json({ success: true, data: { paymentUrl } });
  } catch (error) {
    if (error instanceof Error && error.message === "PAID_NOW") {
      const { payment, session } = error as Error & { payment: { id: number }; session: CheckoutSession };
      await recordOrderPayment(payment.id, id, session);
      return res.status(409).json({ success: false, message: "This order has already been paid." });
    }
    if (error instanceof StripeConfigurationError) return res.status(503).json({ success: false, message: error.message });
    const message = error instanceof Error ? error.message : "";
    if (message === "ORDER_NOT_FOUND") return res.status(404).json({ success: false, message: "Order not found" });
    if (message === "ALREADY_PAID" || message === "ORDER_UNAVAILABLE") return res.status(409).json({ success: false, message: "Order is already paid or unavailable for payment" });
    console.error("Stripe checkout for order failed:", message);
    return res.status(503).json({ success: false, message: "Unable to start the payment. Please try again or contact the store." });
  }
});

// POST /verify: semak status bayaran dengan Stripe selepas pelanggan kembali ke laman web.
/**
 * ROUTE: POST /api/orders/:id/payments/stripe/verify  (SEMAK SELEPAS KEMBALI DARI STRIPE)
 * SIAPA: pemilik pesanan. Dipanggil oleh halaman /payment/:id selepas Stripe menghantar pelanggan kembali.
 * INPUT: { sessionId } dari alamat pulangan (jika ada).
 * CARA: tanya Stripe terus tentang sesi itu (BUKAN percaya pelayar). Jika sessionPaid() benar, rekod bayaran.
 * OUTPUT: state = "paid" (dibayar), "processing" (kaedah tertangguh masih disahkan), "open" (belum dibayar),
 *   "expired" (halaman tamat) atau "none".
 * KENAPA PERLU walaupun ada webhook: pelanggan nampak status "dibayar" serta-merta, tanpa menunggu webhook.
 */
orderPaymentsRouter.post("/orders/:id/payments/stripe/verify", authenticate, async (req: AuthRequest, res) => {
  const id = orderId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid order ID" });
  try {
    const order = await prisma.order.findFirst({ where: { id, customerId: req.customerId! }, select: { id: true, paymentStatus: true } });
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    let state: "paid" | "processing" | "open" | "expired" | "none" = order.paymentStatus === "PAID" ? "paid" : "none";

    if (order.paymentStatus === "UNPAID") {
      // The session the customer came back from (if it belongs to this order), else the latest.
      const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId : null;
      const payment =
        (sessionId && (await prisma.payment.findFirst({ where: { orderId: id, provider: "STRIPE", stripeSessionId: sessionId } }))) ||
        (await prisma.payment.findFirst({ where: { orderId: id, provider: "STRIPE", stripeSessionId: { not: null } }, orderBy: { createdAt: "desc" } }));
      if (payment?.stripeSessionId) {
        const session = await retrieveCheckoutSession(payment.stripeSessionId);
        if (sessionPaid(session, { kind: "order", id, amountSen: amountInSen(payment.amount) })) {
          await recordOrderPayment(payment.id, id, session);
          state = "paid";
        } else {
          // complete + unpaid = a delayed method still confirming.
          state = session.status === "complete" ? "processing" : session.status;
        }
      }
    }

    const latest = await prisma.order.findUniqueOrThrow({ where: { id }, select: { paymentStatus: true } });
    return res.json({ success: true, data: { orderId: id, paymentStatus: latest.paymentStatus, state: latest.paymentStatus === "PAID" ? "paid" : state } });
  } catch (error) {
    if (error instanceof StripeConfigurationError) return res.status(503).json({ success: false, message: error.message });
    console.error("Stripe verification for order failed:", error instanceof Error ? error.message : error);
    return res.status(502).json({ success: false, message: "Unable to check the payment with Stripe. Please try again." });
  }
});
