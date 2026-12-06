// ALIRAN STATUS PESANAN di frontend (sama seperti backend) dan pautan tracking kurier.
/**
 * One order flow for customers and the office, keeping the order status and
 * the shipping status in step (same rules as the backend's utils/order-progress):
 *
 *   Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered
 */

export const ORDER_STEPS = ["PENDING", "CONFIRMED", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];

export const STEP_INFO: Record<OrderStep, { label: string; customer: string; office: string }> = {
  PENDING: { label: "Pending", customer: "Order placed. Waiting for payment.", office: "Waiting for payment." },
  CONFIRMED: { label: "Confirmed", customer: "Payment received and order confirmed.", office: "Paid and confirmed. Start preparing it." },
  PROCESSING: { label: "Processing", customer: "We're preparing your order.", office: "Being prepared or printed." },
  READY_TO_SHIP: { label: "Ready to Ship", customer: "Packed and waiting for the courier.", office: "Packed, waiting for pickup." },
  SHIPPED: { label: "Shipped", customer: "On the way to you.", office: "Handed to the courier." },
  DELIVERED: { label: "Delivered", customer: "Delivered. Enjoy your kit!", office: "Delivered and completed." },
};

type ProgressOrder = {
  status: string;
  shippingStatus: string;
  createdAt: string;
  readyToShipAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  statusHistory?: { status: string; createdAt: string }[];
};

/** Where the order is (null = cancelled). */
// Tentukan langkah semasa pesanan.
export function orderStep(order: Pick<ProgressOrder, "status" | "shippingStatus">): OrderStep | null {
  if (order.status === "CANCELLED") return null;
  if (order.status === "COMPLETED" || order.shippingStatus === "DELIVERED") return "DELIVERED";
  if (order.shippingStatus === "SHIPPED") return "SHIPPED";
  if (order.shippingStatus === "READY_TO_SHIP") return "READY_TO_SHIP";
  if (order.status === "PROCESSING") return "PROCESSING";
  if (order.status === "CONFIRMED") return "CONFIRMED";
  return "PENDING";
}

export const stepIndex = (step: OrderStep) => ORDER_STEPS.indexOf(step);

/** Shipping & tracking can be used from Processing onwards. */
export const shippingOpen = (step: OrderStep | null) => step !== null && stepIndex(step) >= stepIndex("PROCESSING");

/** When each step was reached (latest history entry wins). */
// Masa bagi setiap langkah (dari sejarah status).
export function stepTimes(order: ProgressOrder): Partial<Record<OrderStep, string>> {
  const times: Partial<Record<OrderStep, string>> = { PENDING: order.createdAt };
  for (const entry of order.statusHistory ?? []) {
    if (entry.status === "CONFIRMED" || entry.status === "PROCESSING") times[entry.status] = entry.createdAt;
  }
  if (order.readyToShipAt) times.READY_TO_SHIP = order.readyToShipAt;
  if (order.shippedAt) times.SHIPPED = order.shippedAt;
  const completed = [...(order.statusHistory ?? [])].reverse().find((entry) => entry.status === "COMPLETED");
  if (order.deliveredAt || completed) times.DELIVERED = order.deliveredAt ?? completed!.createdAt;
  return times;
}

export function formatStepTime(value: string) {
  return new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(new Date(value));
}

/** Courier tracking page for a parcel, when the courier is one we know. */
// Pautan halaman tracking kurier.
export function trackingUrl(courierName: string | null | undefined, trackingNumber: string | null | undefined): string | null {
  if (!courierName || !trackingNumber) return null;
  const courier = courierName.toLowerCase();
  const number = encodeURIComponent(trackingNumber);
  if (courier.includes("j&t") || courier.includes("jnt")) return `https://www.jtexpress.my/trajectoryQuery?bills=${number}`;
  if (courier.includes("pos")) return `https://tracking.pos.com.my/tracking/${number}`;
  if (courier.includes("ninja")) return `https://www.ninjavan.co/en-my/tracking?id=${number}`;
  if (courier.includes("dhl")) return `https://www.dhl.com/my-en/home/tracking.html?tracking-id=${number}`;
  return null;
}

export const COURIERS = ["J&T Express", "Pos Laju", "Ninja Van", "DHL eCommerce", "City-Link Express", "GDEX"];
