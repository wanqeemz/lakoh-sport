import type { Order } from "@/lib/types/order";

/** Where an order is, from the customer's point of view (one tab per stage, like a marketplace). */
export type OrderStage = "to-pay" | "processing" | "shipped" | "completed" | "cancelled";

export const ORDER_TABS: { key: "all" | OrderStage; label: string }[] = [
  { key: "all", label: "All" },
  { key: "to-pay", label: "To Pay" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export const STAGE_LABEL: Record<OrderStage, string> = {
  "to-pay": "To pay",
  processing: "Processing",
  shipped: "On the way",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const STAGE_STYLE: Record<OrderStage, string> = {
  "to-pay": "bg-amber-100 text-amber-800",
  processing: "bg-blue-100 text-blue-800",
  shipped: "bg-violet-100 text-violet-800",
  completed: "bg-brand/30 text-ink",
  cancelled: "bg-red-100 text-red-700",
};

export function orderStage(order: Pick<Order, "status" | "paymentStatus" | "shippingStatus">): OrderStage {
  if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") return "cancelled";
  if (order.status === "COMPLETED" || order.shippingStatus === "DELIVERED") return "completed";
  if (order.paymentStatus !== "PAID") return "to-pay";
  if (order.shippingStatus === "SHIPPED") return "shipped";
  return "processing";
}

export function isOrderTab(value: string | null): value is "all" | OrderStage {
  return ORDER_TABS.some((tab) => tab.key === value);
}
