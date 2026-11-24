import { Router } from "express";
import { afterOrderPaid } from "../services/order-notifications";
import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { BillplzConfigurationError, billplzConfig, verifyBillplzSignature, amountInSen } from "../utils/billplz";

export const billplzRouter = Router();

billplzRouter.post("/orders/:id/payments/billplz", authenticate, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return res.status(400).json({ success: false, message: "Invalid order ID" });
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const customerId = req.customerId;
  try {
    const config = billplzConfig();
    const payment = await prisma.$transaction(async (tx) => {
      // Serialize creation across tabs and requests so an order reuses its bill.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findFirst({ where: { id: orderId, customerId }, include: { customer: true } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") throw new Error("ORDER_UNAVAILABLE");
      if (order.paymentStatus === "PAID") throw new Error("ALREADY_PAID");
      const existing = await tx.payment.findFirst({ where: { orderId, provider: "BILLPLZ_SANDBOX", status: "UNPAID", billplzBillId: { not: null } }, orderBy: { createdAt: "desc" } });
      if (existing?.paymentUrl) return existing;
      const response = await fetch(`${config.origin}/api/v3/bills`, {
        method: "POST",
        headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          collection_id: config.collectionId,
          email: order.customer.email,
          name: order.customer.name,
          amount: String(amountInSen(order.total)),
          description: `Lakoh Sport order ${order.orderNumber}`.slice(0, 200),
          callback_url: `${config.backendUrl}/api/payments/billplz/callback`,
          redirect_url: `${config.backendUrl}/api/payments/billplz/redirect`,
          reference_1_label: "Order number",
          reference_1: order.orderNumber,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const bill = await response.json();
      if (!response.ok || typeof bill.id !== "string" || !/^[\w-]+$/.test(bill.id) || typeof bill.url !== "string") throw new Error("BILL_CREATION_FAILED");
      const url = new URL(bill.url);
      if (url.origin !== config.origin || url.pathname !== `/bills/${bill.id}`) throw new Error("BILL_CREATION_FAILED");
      return tx.payment.create({ data: { orderId, provider: "BILLPLZ_SANDBOX", billplzBillId: bill.id, paymentUrl: bill.url, amount: order.total, status: "UNPAID" } });
    }, { maxWait: 5000, timeout: 15000 });
    return res.json({ success: true, data: { paymentId: payment.id, paymentUrl: payment.paymentUrl } });
  } catch (error) {
    if (error instanceof BillplzConfigurationError) return res.status(503).json({ success: false, message: error.message });
    const message = error instanceof Error ? error.message : "";
    if (message === "ORDER_NOT_FOUND") return res.status(404).json({ success: false, message: "Order not found" });
    if (message === "ALREADY_PAID" || message === "ORDER_UNAVAILABLE") return res.status(409).json({ success: false, message: "Order is already paid or unavailable for payment" });
    console.error("Billplz bill creation failed:", message);
    return res.status(503).json({ success: false, message: "Unable to start Billplz payment. Please try again or contact the store." });
  }
});

// Both entry points require a valid signature. Redirects cannot supply an amount;
// only the callback changes payment status, after checking the stored bill total.
billplzRouter.post("/payments/billplz/callback", async (req, res) => {
  try {
    const config = billplzConfig();
    const values = req.body;
    if (!values || typeof values !== "object" || !verifyBillplzSignature(values, config.signatureKey)) return res.status(400).json({ success: false, message: "Invalid signature" });
    if (typeof values.id !== "string" || values.collection_id !== config.collectionId) return res.status(400).json({ success: false, message: "Invalid bill" });

    const payment = await prisma.payment.findUnique({
  where: { billplzBillId: values.id }
});

if (!payment || payment.provider !== "BILLPLZ_SANDBOX") {
  return res.status(404).send("Payment not found");
}

    if (String(values.amount) !== String(amountInSen(payment.amount))) return res.status(400).json({ success: false, message: "Amount mismatch" });
    if (String(values.paid) === "true") {
      if (String(values.paid_amount) !== String(amountInSen(payment.amount))) return res.status(400).json({ success: false, message: "Paid amount mismatch" });
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${payment.orderId} FOR UPDATE`;
        const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
        // Only an open bill can pay the order. A bill retired after the customer
        // edited their order (status FAILED) carries an outdated amount.
        if (current.status !== "UNPAID") {
          if (current.status === "FAILED") console.warn(`Billplz callback for retired payment ${current.id} (order ${payment.orderId}) ignored`);
          return;
        }
        // Preserve fulfilment/cancellation status, including late payments.
        await tx.payment.update({ where: { id: payment.id }, data: { status: "PAID", paidAt: new Date() } });
        await tx.order.updateMany({ where: { id: payment.orderId, paymentStatus: { not: "REFUNDED" } }, data: { paymentStatus: "PAID" } });
      });
      void afterOrderPaid(payment.orderId);
    }
    // Unsuccessful attempts leave a bill due and retryable; never downgrade PAID.
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to process callback" });
  }
});

billplzRouter.get("/payments/billplz/redirect", async (req, res) => {
  try {
    const config = billplzConfig();
    const query = new URL(req.originalUrl, "http://localhost").searchParams;
    const values: Record<string, unknown> = {};
    for (const [name, value] of query) {
      const match = /^billplz\[([a-z_]+)\]$/.exec(name);
      if (!match?.[1] || Object.prototype.hasOwnProperty.call(values, match[1])) return res.status(400).send("Invalid payment redirect");
      values[match[1]] = value;
    }
    if (!verifyBillplzSignature(values, config.signatureKey, "billplz") || typeof values.id !== "string") return res.status(400).send("Invalid payment signature");
    const payment = await prisma.payment.findUnique({ where: { billplzBillId: values.id } });
    if (!payment || payment.provider !== "BILLPLZ_SANDBOX") return res.status(404).send("Payment not found");
    return res.redirect(303, `${config.frontendUrl}/payment/${payment.orderId}?returned=1`);
  } catch {
    return res.status(500).send("Unable to return to your order. Please check your order history.");
  }
});


billplzRouter.post(
  "/orders/:id/payments/billplz/verify",
  authenticate,
  async (req: AuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);
      const customerId = req.customerId;

      if (
        !Number.isSafeInteger(orderId) ||
        orderId <= 0 ||
        typeof customerId !== "number"
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid request"
        });
      }

      const config = billplzConfig();

      const order = await prisma.order.findFirst({
        where: { id: orderId, customerId }
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found"
        });
      }

      const payment = await prisma.payment.findFirst({
        where: {
          orderId,
          provider: "BILLPLZ_SANDBOX"
        },
        orderBy: { createdAt: "desc" }
      });

      if (!payment?.billplzBillId) {
        return res.status(404).json({
          success: false,
          message: "Billplz payment not found"
        });
      }

      const response = await fetch(
        `${config.origin}/api/v3/bills/${encodeURIComponent(payment.billplzBillId)}`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(
              `${config.apiKey}:`
            ).toString("base64")}`
          },
          signal: AbortSignal.timeout(10000)
        }
      );

      if (!response.ok) {
        return res.status(502).json({
          success: false,
          message: "Unable to verify Billplz payment"
        });
      }

      const bill = await response.json();
      const expectedAmount = amountInSen(payment.amount);

      if (
        bill.id !== payment.billplzBillId ||
        bill.collection_id !== config.collectionId ||
        Number(bill.amount) !== expectedAmount
      ) {
        return res.status(400).json({
          success: false,
          message: "Payment verification mismatch"
        });
      }

      const isPaid =
        bill.paid === true &&
        bill.state === "paid" &&
        Number(bill.paid_amount) === expectedAmount;

      if (isPaid) {
        await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`
            SELECT id FROM orders
            WHERE id = ${orderId}
            FOR UPDATE
          `;

          const current = await tx.payment.findUniqueOrThrow({
            where: { id: payment.id }
          });

          if (current.status === "UNPAID") {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: "PAID",
                paidAt: bill.paid_at
                  ? new Date(bill.paid_at)
                  : new Date()
              }
            });

            await tx.order.updateMany({
              where: {
                id: orderId,
                paymentStatus: { not: "REFUNDED" }
              },
              data: {
                paymentStatus: "PAID"
              }
            });
          }
        });
        void afterOrderPaid(orderId);
      }

      // Report what was actually recorded (a retired bill never marks the order paid).
      const latest = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { paymentStatus: true }
      });

      return res.json({
        success: true,
        data: {
          orderId,
          paymentStatus: latest.paymentStatus
        }
      });
    } catch (error) {
      console.error("Billplz verification failed:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to verify payment"
      });
    }
  }
);
