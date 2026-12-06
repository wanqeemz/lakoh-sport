// ALIRAN STATUS PESANAN: Pending -> Confirmed -> Processing -> Ready to Ship -> Shipped -> Delivered.
// Menyelaraskan status pesanan dan status penghantaran.
import type { OrderStatus, ShippingStatus } from "../generated/prisma/client";

/**
 * One order flow that keeps the order status and the shipping status in step:
 *
 *   Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered
 *
 *   step            order status   shipping status
 *   PENDING         PENDING        NOT_SHIPPED
 *   CONFIRMED       CONFIRMED      NOT_SHIPPED
 *   PROCESSING      PROCESSING     NOT_SHIPPED
 *   READY_TO_SHIP   PROCESSING     READY_TO_SHIP
 *   SHIPPED         PROCESSING     SHIPPED
 *   DELIVERED       COMPLETED      DELIVERED
 *
 * Cancelled orders sit outside the flow. Shipping (Ready to Ship onwards) is
 * only possible once the order is paid and in Processing.
 */

// Senarai langkah mengikut urutan.
export const ORDER_STEPS = ["PENDING", "CONFIRMED", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];

export const STEP_LABEL: Record<OrderStep, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  READY_TO_SHIP: "Ready to Ship",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
};

// Nilai status pesanan dan status penghantaran bagi setiap langkah.
export const STEP_FIELDS: Record<OrderStep, { status: OrderStatus; shippingStatus: ShippingStatus }> = {
  PENDING: { status: "PENDING", shippingStatus: "NOT_SHIPPED" },
  CONFIRMED: { status: "CONFIRMED", shippingStatus: "NOT_SHIPPED" },
  PROCESSING: { status: "PROCESSING", shippingStatus: "NOT_SHIPPED" },
  READY_TO_SHIP: { status: "PROCESSING", shippingStatus: "READY_TO_SHIP" },
  SHIPPED: { status: "PROCESSING", shippingStatus: "SHIPPED" },
  DELIVERED: { status: "COMPLETED", shippingStatus: "DELIVERED" },
};

/** Where an order is in the flow (null = cancelled). */
// Tentukan pesanan ini berada di langkah mana.
export function orderStep(order: { status: OrderStatus; shippingStatus: ShippingStatus }): OrderStep | null {
  if (order.status === "CANCELLED") return null;
  if (order.status === "COMPLETED" || order.shippingStatus === "DELIVERED") return "DELIVERED";
  if (order.shippingStatus === "SHIPPED") return "SHIPPED";
  if (order.shippingStatus === "READY_TO_SHIP") return "READY_TO_SHIP";
  if (order.status === "PROCESSING") return "PROCESSING";
  if (order.status === "CONFIRMED") return "CONFIRMED";
  return "PENDING";
}

export const stepIndex = (step: OrderStep) => ORDER_STEPS.indexOf(step);

/** Steps from which shipping & tracking can be used (the order is being prepared). */
export const SHIPPING_STEPS: OrderStep[] = ["PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED"];

// Semak sama ada Office boleh pindahkan pesanan dari satu langkah ke langkah lain;
// pulangkan sebab jika tidak boleh.
/**
 * Why the office can't move an order from `from` to `to`, or null when it can.
 * Forward moves may skip steps. Going back is only for correcting the shipping
 * part (e.g. Shipped → Ready to Ship); confirmed / delivered orders can't go back.
 */
export function stepProblem(
  from: OrderStep,
  to: OrderStep,
  order: { paymentStatus: string },
  tracking: { courierName?: string | null; trackingNumber?: string | null }
): string | null {
  if (to === "PENDING") return "An order can't go back to Pending.";
  if (from === "DELIVERED") return "This order is delivered and completed.";
  const back = stepIndex(to) < stepIndex(from);
  if (back && stepIndex(to) < stepIndex("PROCESSING")) return "A confirmed order can't go back to an earlier step.";
  if (stepIndex(to) >= stepIndex("READY_TO_SHIP") && order.paymentStatus !== "PAID") {
    return "This order hasn't been paid yet. It can be shipped once the payment is confirmed.";
  }
  if (to === "SHIPPED" && !(tracking.courierName?.trim() && tracking.trackingNumber?.trim())) {
    return "Enter the courier and tracking number to mark the order as shipped.";
  }
  return null;
}
