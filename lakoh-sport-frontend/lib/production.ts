// PERINGKAT PENGELUARAN jersi custom (reka bentuk -> pengeluaran -> siap) dan label paparan.
/**
 * Custom jersey order flow, shared by the customer order page and the office:
 * Order Received → Payment Confirmed → Design Submitted → Design Under Review →
 * Design Approved → Sent to Production → Production in Progress →
 * Production Completed → Ready for Delivery/Collection → Completed.
 *
 * The office sets the middle part (the production stage); the first two and the
 * last steps come from the order itself.
 */

export type ProductionStage =
  | "DESIGN_SUBMITTED"
  | "DESIGN_UNDER_REVIEW"
  | "REVISION_REQUESTED"
  | "DESIGN_APPROVED"
  | "SENT_TO_PRODUCTION"
  | "IN_PRODUCTION"
  | "PRODUCTION_COMPLETED"
  | "READY";

export type StageHistory = { id: number; orderId: number; stage: ProductionStage; note: string | null; createdAt: string };

export const STAGE_LABEL: Record<ProductionStage, string> = {
  DESIGN_SUBMITTED: "Design Submitted",
  DESIGN_UNDER_REVIEW: "Design Under Review",
  REVISION_REQUESTED: "Revision Requested",
  DESIGN_APPROVED: "Design Approved",
  SENT_TO_PRODUCTION: "Sent to Production",
  IN_PRODUCTION: "Production in Progress",
  PRODUCTION_COMPLETED: "Production Completed",
  READY: "Ready for Delivery / Collection",
};

/** Stages where the jerseys are being made: the customer can't edit the design. */
export const PRODUCTION_LOCKED: ProductionStage[] = ["SENT_TO_PRODUCTION", "IN_PRODUCTION", "PRODUCTION_COMPLETED", "READY"];

export type FlowStepKey =
  | "RECEIVED"
  | "PAID"
  | "DESIGN_SUBMITTED"
  | "DESIGN_UNDER_REVIEW"
  | "DESIGN_APPROVED"
  | "SENT_TO_PRODUCTION"
  | "IN_PRODUCTION"
  | "PRODUCTION_COMPLETED"
  | "READY"
  | "COMPLETED";

export const FLOW_STEPS: { key: FlowStepKey; title: string; description: string }[] = [
  { key: "RECEIVED", title: "Order Received", description: "We've got your order." },
  { key: "PAID", title: "Payment Confirmed", description: "Your payment has been received." },
  { key: "DESIGN_SUBMITTED", title: "Design Submitted", description: "Your design is with our design team." },
  { key: "DESIGN_UNDER_REVIEW", title: "Design Under Review", description: "We're checking your design is ready to print." },
  { key: "DESIGN_APPROVED", title: "Design Approved", description: "Your design is approved for printing." },
  { key: "SENT_TO_PRODUCTION", title: "Sent to Production", description: "Your jerseys are queued for production." },
  { key: "IN_PRODUCTION", title: "Production in Progress", description: "Your jerseys are being printed and sewn." },
  { key: "PRODUCTION_COMPLETED", title: "Production Completed", description: "Finished and going through a final check." },
  { key: "READY", title: "Ready for Delivery / Collection", description: "Packed and ready to go." },
  { key: "COMPLETED", title: "Completed", description: "Enjoy your new kit!" },
];

const STAGE_STEP: Record<ProductionStage, number> = {
  DESIGN_SUBMITTED: 2,
  DESIGN_UNDER_REVIEW: 3,
  REVISION_REQUESTED: 3,
  DESIGN_APPROVED: 4,
  SENT_TO_PRODUCTION: 5,
  IN_PRODUCTION: 6,
  PRODUCTION_COMPLETED: 7,
  READY: 8,
};

type FlowOrder = {
  status: string;
  paymentStatus: string;
  shippingStatus: string;
  productionStage?: ProductionStage | null;
};

/** Index in FLOW_STEPS of the latest step the order has reached. */
// Kedudukan pesanan dalam aliran pengeluaran.
export function flowStep(order: FlowOrder): number {
  if (order.status === "COMPLETED") return 9;
  let step = 0;
  if (order.paymentStatus === "PAID") step = 1;
  if (order.productionStage) step = Math.max(step, STAGE_STEP[order.productionStage]);
  if (order.shippingStatus === "SHIPPED" || order.shippingStatus === "DELIVERED") step = Math.max(step, 8);
  return step;
}

/** The office's next usual move from a stage (null = nothing obvious). */
// Peringkat seterusnya selepas peringkat semasa.
export function nextStage(stage: ProductionStage | null | undefined): ProductionStage | null {
  switch (stage) {
    case "DESIGN_SUBMITTED":
      return "DESIGN_UNDER_REVIEW";
    case "DESIGN_UNDER_REVIEW":
      return "DESIGN_APPROVED";
    case "REVISION_REQUESTED":
      return null;
    case "DESIGN_APPROVED":
      return "SENT_TO_PRODUCTION";
    case "SENT_TO_PRODUCTION":
      return "IN_PRODUCTION";
    case "IN_PRODUCTION":
      return "PRODUCTION_COMPLETED";
    case "PRODUCTION_COMPLETED":
      return "READY";
    default:
      return null;
  }
}

export function formatFlowTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(timestamp));
}
