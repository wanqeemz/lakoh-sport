"use client";
// LANGKAH STATUS PESANAN dan panel tracking penghantaran.

import { useState } from "react";
import { Check, CircleDashed, ClipboardCheck, Copy, ExternalLink, PackageCheck, PackageOpen, Truck, XCircle, type LucideIcon } from "lucide-react";

import { ORDER_STEPS, STEP_INFO, formatStepTime, orderStep, shippingOpen, stepIndex, stepTimes, trackingUrl, type OrderStep } from "@/lib/order-progress";
import { cn } from "@/lib/utils";

const ICONS: Record<OrderStep, LucideIcon> = {
  PENDING: CircleDashed,
  CONFIRMED: ClipboardCheck,
  PROCESSING: PackageOpen,
  READY_TO_SHIP: PackageCheck,
  SHIPPED: Truck,
  DELIVERED: Check,
};

export type ProgressOrder = {
  status: string;
  paymentStatus: string;
  shippingStatus: string;
  createdAt: string;
  readyToShipAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  statusHistory?: { status: string; createdAt: string }[];
};

/**
 * Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered.
 * A row of steps on wide screens, a list on phones; each reached step shows
 * when it happened.
 */
// Paparan langkah status (Pending -> Delivered).
export function OrderStepper({ order, audience = "customer" }: { order: ProgressOrder; audience?: "customer" | "office" }) {
  const step = orderStep(order);
  if (!step) {
    const cancelled = [...(order.statusHistory ?? [])].reverse().find((entry) => entry.status === "CANCELLED");
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
        <XCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" />
        <div>
          <p className="font-semibold text-red-700 dark:text-red-400">Order cancelled</p>
          <p className="mt-0.5 text-sm text-red-600 dark:text-red-300">
            {order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED" ? "This order was cancelled. Any payment is refunded by our team." : "This order was cancelled."}
          </p>
          {cancelled && <p className="mt-1 text-xs text-red-600 dark:text-red-300">{formatStepTime(cancelled.createdAt)}</p>}
        </div>
      </div>
    );
  }
  const current = stepIndex(step);
  const times = stepTimes(order);

  return (
    <ol className="grid gap-0 sm:grid-cols-6 sm:gap-2" aria-label="Order progress">
      {ORDER_STEPS.map((key, index) => {
        const Icon = ICONS[key];
        const reached = index <= current;
        const isCurrent = index === current && key !== "DELIVERED";
        const finished = index < current || key === "DELIVERED";
        const info = STEP_INFO[key];
        return (
          <li key={key} aria-current={index === current ? "step" : undefined} className="relative flex gap-3 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
            {/* connector */}
            {index < ORDER_STEPS.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute left-[17px] top-9 h-[calc(100%-28px)] w-0.5 sm:left-[calc(50%+22px)] sm:top-[17px] sm:h-0.5 sm:w-[calc(100%-36px)]",
                  index < current ? "bg-brand-strong" : "bg-border"
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                reached && finished && "border-brand-strong bg-brand-strong text-white dark:text-ink",
                isCurrent && "border-brand bg-brand text-brand-foreground ring-4 ring-brand/30",
                !reached && "border-border bg-background text-muted-foreground"
              )}
            >
              {finished && reached && key !== "DELIVERED" ? <Check className="size-4" /> : <Icon className="size-4" />}
            </span>
            <div className="min-w-0 pb-6 sm:pb-0">
              <p className={cn("text-sm font-semibold leading-tight", !reached && "text-muted-foreground")}>
                {info.label}
                {isCurrent && <span className="ml-2 rounded-full bg-brand/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground sm:hidden">Now</span>}
              </p>
              <p className={cn("mt-0.5 text-xs", reached ? "text-muted-foreground" : "text-muted-foreground/70", "sm:hidden")}>
                {audience === "office" ? info.office : info.customer}
              </p>
              {reached && times[key] && <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">{formatStepTime(times[key]!)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The current step in words (shown above the stepper). */
export function StepSummary({ order, audience = "customer" }: { order: ProgressOrder; audience?: "customer" | "office" }) {
  const step = orderStep(order);
  if (!step) return null;
  const info = STEP_INFO[step];
  return (
    <p className="text-sm text-muted-foreground">
      <span className="font-semibold text-foreground">{info.label}</span> · {audience === "office" ? info.office : info.customer}
    </p>
  );
}

/** Courier, tracking number (copy), track link; or why tracking isn't there yet. */
// Panel kurier dan nombor tracking.
export function TrackingPanel({ order }: { order: ProgressOrder }) {
  const [copied, setCopied] = useState(false);
  const step = orderStep(order);
  const url = trackingUrl(order.courierName, order.trackingNumber);

  if (!step) return null;
  if (!shippingOpen(step)) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <Truck className="mt-0.5 size-5 shrink-0" />
        <p>Shipping &amp; tracking become available once your order is being processed.</p>
      </div>
    );
  }
  if (!order.trackingNumber) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <Truck className="mt-0.5 size-5 shrink-0" />
        <p>{step === "READY_TO_SHIP" ? "Your parcel is packed. The tracking number appears here as soon as the courier picks it up." : step === "DELIVERED" ? "Delivered." : "We're preparing your order. Tracking details appear here once it is shipped."}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Truck className="mt-0.5 size-5 shrink-0 text-brand-strong" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{order.courierName ?? "Courier"}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-background px-2 py-0.5 text-sm">{order.trackingNumber}</code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(order.trackingNumber!).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                });
              }}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-medium text-ink-foreground hover:bg-ink/90 dark:bg-brand dark:text-brand-foreground"
        >
          Track parcel <ExternalLink className="size-3.5" />
        </a>
      )}
    </div>
  );
}
