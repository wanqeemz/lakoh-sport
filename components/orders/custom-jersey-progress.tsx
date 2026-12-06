// KEMAJUAN JERSI CUSTOM untuk pelanggan: reka bentuk -> pengeluaran -> siap -> dihantar.
import Link from "next/link";
import { AlertTriangle, Check } from "lucide-react";

import { FLOW_STEPS, flowStep, formatFlowTime, type FlowStepKey, type ProductionStage, type StageHistory } from "@/lib/production";
import { cn } from "@/lib/utils";

type ProgressOrder = {
  createdAt: string;
  status: string;
  paymentStatus: string;
  shippingStatus: string;
  courierName?: string | null;
  productionStage?: ProductionStage | null;
  productionNote?: string | null;
  stageHistory?: StageHistory[];
  statusHistory?: { status: string; createdAt: string }[];
};

/** When each step happened, from the order and its histories (latest entry wins). */
function stepTimes(order: ProgressOrder): Partial<Record<FlowStepKey, string>> {
  const times: Partial<Record<FlowStepKey, string>> = { RECEIVED: order.createdAt };
  for (const entry of order.stageHistory ?? []) {
    // A revision request is shown on the review step.
    times[entry.stage === "REVISION_REQUESTED" ? "DESIGN_UNDER_REVIEW" : (entry.stage as FlowStepKey)] = entry.createdAt;
  }
  const completed = [...(order.statusHistory ?? [])].reverse().find((entry) => entry.status === "COMPLETED");
  if (completed) times.COMPLETED = completed.createdAt;
  return times;
}

/**
 * The 10-step custom jersey flow (Order Received … Completed). Shows the
 * office's revision request, with a link to edit the design, when there is one.
 */
// Komponen langkah kemajuan.
export function CustomJerseyProgress({ order, editHref }: { order: ProgressOrder; editHref?: string | null }) {
  const reached = flowStep(order);
  const times = stepTimes(order);
  const revision = order.productionStage === "REVISION_REQUESTED";
  const shipped = order.shippingStatus === "SHIPPED" || order.shippingStatus === "DELIVERED";

  return (
    <ol className="space-y-0">
      {FLOW_STEPS.map((step, index) => {
        const done = index < reached || (index === reached && step.key === "COMPLETED");
        const current = index === reached && step.key !== "COMPLETED";
        const needsChange = revision && step.key === "DESIGN_UNDER_REVIEW";
        const isReached = index <= reached;
        const description =
          needsChange
            ? "Our team needs a change before printing."
            : step.key === "READY" && shipped
              ? `Shipped${order.courierName ? ` with ${order.courierName}` : ""}.`
              : step.key === "PAID" && order.paymentStatus !== "PAID" && index === reached + 1
                ? "Waiting for your payment."
                : step.description;

        return (
          <li key={step.key} className="flex gap-4">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                  needsChange
                    ? "border-amber-500 bg-amber-500 text-white"
                    : isReached
                      ? "border-brand-strong bg-brand text-brand-foreground"
                      : "border-muted-foreground/30 bg-background text-muted-foreground",
                  current && !needsChange && "ring-4 ring-brand/30"
                )}
              >
                {needsChange ? <AlertTriangle className="size-4" /> : done ? <Check className="size-4" /> : index + 1}
              </span>
              {index < FLOW_STEPS.length - 1 && (
                <span className={cn("my-1 min-h-7 w-0.5 flex-1", index < reached ? "bg-brand-strong" : "bg-muted-foreground/20")} />
              )}
            </div>
            <div className="min-w-0 pb-5">
              <p className={cn("font-semibold leading-8", !isReached && "text-muted-foreground")}>
                {needsChange ? "Revision Requested" : step.title}
                {current && !needsChange && (
                  <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] font-semibold text-brand-strong">Current</span>
                )}
              </p>
              <p className="text-sm text-muted-foreground">{description}</p>
              {isReached && times[step.key] && <p className="mt-0.5 text-xs text-muted-foreground/80">{formatFlowTime(times[step.key]!)}</p>}
              {needsChange && (
                <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
                  {order.productionNote && (
                    <p>
                      <span className="font-semibold">Note from our team:</span> {order.productionNote}
                    </p>
                  )}
                  {editHref && (
                    <Link href={editHref} className="mt-2 inline-flex font-semibold underline underline-offset-4">
                      Update my design
                    </Link>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
