// Tab status pesanan di halaman 'Pesanan saya' (Unpaid, To ship, To receive ...).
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
  "to-pay": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  processing: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  shipped: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  completed: "bg-brand/30 text-ink dark:bg-brand/15 dark:text-brand",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

// Tentukan tab mana pesanan ini berada.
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
