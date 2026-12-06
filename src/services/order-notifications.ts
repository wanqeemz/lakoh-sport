// NOTIFIKASI PESANAN: apa yang dimaklumkan kepada pelanggan dan Office
// setiap kali pesanan bergerak ke peringkat seterusnya.
import prisma from "../config/prisma";
import type { OrderStatus, ProductionStage } from "../generated/prisma/client";
import { notifyAdmins, notifyCustomer } from "./notifications";
import { sendEmail } from "./email.service";
import { escapeHtml } from "../utils/html";
import { ensureInvoice } from "./invoice";
import { productionItemsWhere } from "../utils/team-artwork";

/**
 * What customers and the office are told when an order moves on. Call these
 * after the database change has committed; they never throw.
 */

// Peringkat pengeluaran jersi custom mengikut urutan.
export const STAGE_ORDER: ProductionStage[] = [
  "DESIGN_SUBMITTED",
  "DESIGN_UNDER_REVIEW",
  "REVISION_REQUESTED",
  "DESIGN_APPROVED",
  "SENT_TO_PRODUCTION",
  "IN_PRODUCTION",
  "PRODUCTION_COMPLETED",
  "READY",
];

/** Stages at which the jerseys are being made: the design can't change any more. */
export const PRODUCTION_LOCKED: ProductionStage[] = ["SENT_TO_PRODUCTION", "IN_PRODUCTION", "PRODUCTION_COMPLETED", "READY"];

const STAGE_MESSAGE: Record<ProductionStage, { title: string; body: string }> = {
  DESIGN_SUBMITTED: { title: "Design submitted", body: "Your jersey design and details are with our design team and will be reviewed shortly." },
  DESIGN_UNDER_REVIEW: { title: "Design under review", body: "Our team is checking your jersey design and artwork for printing." },
  REVISION_REQUESTED: { title: "Design revision needed", body: "Our team needs a change to your jersey design before it can be printed. Please check the note and update it (or reply in chat)." },
  DESIGN_APPROVED: { title: "Design approved", body: "Your jersey design has been approved and will be sent to production." },
  SENT_TO_PRODUCTION: { title: "Sent to production", body: "Your jerseys have been sent to production." },
  IN_PRODUCTION: { title: "Production in progress", body: "Your jerseys are being printed and sewn." },
  PRODUCTION_COMPLETED: { title: "Production completed", body: "Your jerseys are finished and going through a final check." },
  READY: { title: "Ready for delivery / collection", body: "Your jerseys are packed and ready for delivery or collection." },
};

const customerLink = (orderId: number) => `/orders/${orderId}`;
const officeLink = (orderId: number) => `/office/orders/${orderId}`;

// Dapatkan maklumat ringkas pesanan untuk mesej notifikasi.
async function orderInfo(orderId: number) {
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      total: true,
      productionStage: true,
      paymentStatus: true,
      customer: { select: { name: true } },
      items: { where: productionItemsWhere, select: { id: true }, take: 1 },
    },
  });
}

// Pesanan baru dibuat: maklumkan pelanggan dan Office.
export async function notifyOrderPlaced(orderId: number): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  const custom = order.items.length > 0;
  await notifyCustomer(
    order.customerId,
    {
      type: "ORDER_PLACED",
      title: `Order received · ${order.orderNumber}`,
      body: `We've received your order (RM ${order.total.toFixed(2)}). ${custom ? "Once it's paid, our team will review your jersey design." : "Complete the payment and we'll start preparing it."}`,
      link: customerLink(order.id),
      dedupeKey: `order:${order.id}:placed`,
    },
    { email: true }
  );
  await notifyAdmins({
    type: "NEW_ORDER",
    title: `New order ${order.orderNumber}`,
    body: `${order.customer.name} placed an order for RM ${order.total.toFixed(2)}${custom ? " (made to order)" : ""}. Awaiting payment.`,
    link: officeLink(order.id),
    dedupeKey: `order:${order.id}:placed`,
  });
}

// Pesanan sudah dibayar: sahkan pesanan, keluarkan invois, mulakan aliran jersi custom
// dan maklumkan semua pihak.
/**
 * The order is paid: confirm it (Pending → Confirmed), issue its invoice,
 * start the custom jersey flow (Design Submitted) and tell the customer and
 * the office. Safe to call more than once.
 */
export async function afterOrderPaid(orderId: number): Promise<void> {
  try {
    const order = await orderInfo(orderId);
    if (!order || order.paymentStatus !== "PAID") return;
    const custom = order.items.length > 0;
    // Paid = confirmed: the order moves on from Pending by itself.
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({ where: { id: orderId, status: "PENDING", paymentStatus: "PAID" }, data: { status: "CONFIRMED" } });
      if (count) await tx.orderStatusHistory.create({ data: { orderId, status: "CONFIRMED" } });
    });
    const invoice = await ensureInvoice(orderId).catch((error) => {
      console.error(`Invoice for order ${orderId} failed:`, error);
      return null;
    });
    if (custom && order.productionStage === null) {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.order.updateMany({
          where: { id: orderId, productionStage: null, paymentStatus: "PAID", status: { not: "CANCELLED" } },
          data: { productionStage: "DESIGN_SUBMITTED" },
        });
        if (count) await tx.orderStageHistory.create({ data: { orderId, stage: "DESIGN_SUBMITTED" } });
      });
    }
    await notifyCustomer(
      order.customerId,
      {
        type: "PAYMENT_CONFIRMED",
        title: `Payment confirmed · ${order.orderNumber}`,
        body: custom
          ? `We've received your payment of RM ${order.total.toFixed(2)}. Your jersey design has been submitted to our design team for review.${invoice ? ` Your invoice ${invoice.number} is ready to download on the order page.` : ""}`
          : `We've received your payment of RM ${order.total.toFixed(2)}. We're preparing your order.${invoice ? ` Your invoice ${invoice.number} is ready to download on the order page.` : ""}`,
        link: customerLink(order.id),
        dedupeKey: `order:${order.id}:paid`,
      },
      { email: true }
    );
    await notifyAdmins({
      type: "ORDER_PAID",
      title: `Payment received · ${order.orderNumber}`,
      body: `${order.customer.name} paid RM ${order.total.toFixed(2)}.${custom ? " The jersey design is ready for review." : " Ready to prepare."}`,
      link: officeLink(order.id),
      dedupeKey: `order:${order.id}:paid`,
    });
  } catch (error) {
    console.error(`afterOrderPaid(${orderId}) failed:`, error);
  }
}

/** The office moved a custom jersey order to a new production stage. */
export async function notifyStageChanged(orderId: number, stage: ProductionStage, note: string | null, historyId: number): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  const message = STAGE_MESSAGE[stage];
  await notifyCustomer(
    order.customerId,
    {
      type: `STAGE_${stage}`,
      title: `${message.title} · ${order.orderNumber}`,
      body: note ? `${message.body} Note from our team: ${note}` : message.body,
      link: customerLink(order.id),
      dedupeKey: `stage:${historyId}`,
    },
    { email: true }
  );
}

const STATUS_MESSAGE: Partial<Record<OrderStatus, { title: string; body: string }>> = {
  CONFIRMED: { title: "Order confirmed", body: "Your order has been confirmed by our team." },
  PROCESSING: { title: "Order being prepared", body: "Your order is being prepared." },
  COMPLETED: { title: "Order completed", body: "Your order is complete. We hope you enjoy it! You can leave a review from your account." },
  CANCELLED: { title: "Order cancelled", body: "Your order has been cancelled. If you already paid, our team will contact you about the refund." },
};

/** The office changed the order status (or delivery completed it). */
export async function notifyStatusChanged(orderId: number, status: OrderStatus): Promise<void> {
  const message = STATUS_MESSAGE[status];
  if (!message) return;
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  await notifyCustomer(
    order.customerId,
    {
      type: `ORDER_${status}`,
      title: `${message.title} · ${order.orderNumber}`,
      body: message.body,
      link: customerLink(order.id),
      dedupeKey: `order:${order.id}:status:${status}`,
    },
    { email: true }
  );
}

/** The customer cancelled their own order. */
export async function notifyCustomerCancelled(orderId: number): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  await notifyCustomer(order.customerId, {
    type: "ORDER_CANCELLED",
    title: `Order cancelled · ${order.orderNumber}`,
    body: "You cancelled this order.",
    link: customerLink(order.id),
    dedupeKey: `order:${order.id}:status:CANCELLED`,
  });
  await notifyAdmins({
    type: "ORDER_CANCELLED",
    title: `Order cancelled · ${order.orderNumber}`,
    body: `${order.customer.name} cancelled their unpaid order.`,
    link: officeLink(order.id),
    dedupeKey: `order:${order.id}:cancelled`,
  });
}

/** Packed and waiting for the courier. */
export async function notifyReadyToShip(orderId: number): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  await notifyCustomer(order.customerId, {
    type: "ORDER_READY_TO_SHIP",
    title: `Ready to ship · ${order.orderNumber}`,
    body: "Your order is packed and waiting for the courier. Tracking details will follow once it is shipped.",
    link: customerLink(order.id),
    dedupeKey: `order:${order.id}:ready`,
  });
}

/** Shipped: the email with tracking details is sent separately; this is the bell entry. */
export async function notifyShipped(orderId: number, courier: string | null, tracking: string | null): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  await notifyCustomer(order.customerId, {
    type: "ORDER_SHIPPED",
    title: `Order shipped · ${order.orderNumber}`,
    body: `Your parcel is on its way${courier ? ` with ${courier}` : ""}${tracking ? ` (tracking ${tracking})` : ""}. Tap "Order received" on your order once it arrives.`,
    link: customerLink(order.id),
    dedupeKey: `order:${order.id}:shipped:${tracking ?? ""}`.slice(0, 110),
  });
}

/** The customer edited a custom jersey design after ordering. */
export async function notifyDesignEdited(orderId: number, designVersion: number): Promise<void> {
  const order = await orderInfo(orderId).catch(() => null);
  if (!order) return;
  await notifyAdmins({
    type: "DESIGN_UPDATED",
    title: `Design updated · ${order.orderNumber}`,
    body: `${order.customer.name} changed their custom jersey design (version ${designVersion}).${order.productionStage ? " Please review it again." : ""}`,
    link: officeLink(order.id),
  });
}

/** Courier tracking page for a parcel, when the courier is one we know. */
// Pautan halaman penjejakan kurier (J&T, Pos Laju ...) untuk nombor tracking.
export function trackingUrl(courierName: string | null | undefined, trackingNumber: string | null | undefined) {
  const courier = courierName?.toLowerCase() ?? "";
  const number = encodeURIComponent(trackingNumber ?? "");
  if (courier.includes("j&t") || courier.includes("jnt")) return `https://www.jtexpress.my/trajectoryQuery?bills=${number}`;
  if (courier.includes("pos")) return `https://tracking.pos.com.my/tracking/${number}`;
  if (courier.includes("ninja")) return `https://www.ninjavan.co/en-my/tracking?id=${number}`;
  if (courier.includes("dhl")) return `https://www.dhl.com/my-en/home/tracking.html?tracking-id=${number}`;
  return null;
}

/** Email the customer the courier and tracking number once the parcel has left. Never throws. */
// Email nombor tracking kepada pelanggan selepas bungkusan dihantar.
export async function sendShippedEmail(orderId: number): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { orderNumber: true, courierName: true, trackingNumber: true, customer: { select: { name: true, email: true } } },
    });
    if (!order) return;
    const url = trackingUrl(order.courierName, order.trackingNumber);
    const tracking = order.trackingNumber ?? "";
    const sent = await sendEmail({
      to: order.customer.email,
      subject: `Your Lakoh Sport order ${order.orderNumber} has shipped`,
      text: [
        `Hi ${order.customer.name},`,
        "",
        `Your order ${order.orderNumber} has been shipped.`,
        "",
        `Courier: ${order.courierName ?? "Not specified"}`,
        `Tracking number: ${tracking || "Not available"}`,
        ...(url ? [`Track your parcel: ${url}`] : []),
        "",
        'When it arrives, tap "Order received" on your order page. Then you can rate your items.',
        "",
        "Thank you for shopping with Lakoh Sport.",
      ].join("\n"),
      html: `
        <h2>Your order has shipped!</h2>
        <p>Hi ${escapeHtml(order.customer.name)},</p>
        <p>Your Lakoh Sport order <strong>${escapeHtml(order.orderNumber)}</strong> has been shipped.</p>
        <p><strong>Courier:</strong> ${escapeHtml(order.courierName ?? "Not specified")}<br>
        <strong>Tracking number:</strong> ${escapeHtml(tracking || "Not available")}</p>
        ${url ? `<p><a href="${escapeHtml(url)}">Track your parcel</a></p>` : ""}
        <p>When it arrives, tap <strong>Order received</strong> on your order page. Then you can rate your items.</p>
        <p>Thank you for shopping with Lakoh Sport.</p>
      `,
    });
    if (!sent) console.error(`Shipping notification email failed for order ${order.orderNumber}`);
  } catch (error) {
    console.error(`sendShippedEmail(${orderId}) failed:`, error);
  }
}
