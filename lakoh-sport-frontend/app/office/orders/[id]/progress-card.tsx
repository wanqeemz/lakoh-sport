"use client";
// KAD LANGKAH PESANAN: Confirmed -> Processing -> Ready to Ship -> Shipped -> Delivered,
// serta batal pesanan.

import { useState } from "react";
import { PackageCheck, ArrowRight, Ban, Loader2, Lock, Save, Truck } from "lucide-react";

import { useAdminRole } from "@/components/auth/admin-guard";
import { OrderStepper, StepSummary, TrackingPanel } from "@/components/orders/order-progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { updateOrderProgress, updateOrderStatus, type AdminOrder } from "@/lib/api/admin-orders";
import { COURIERS, ORDER_STEPS, STEP_INFO, orderStep, shippingOpen, stepIndex, type OrderStep } from "@/lib/order-progress";
import { PRODUCTION_LOCKED } from "@/lib/production";

/**
 * Office › Order: one place for the order status and shipping, kept in step:
 * Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered.
 * Shipping & tracking unlock at Processing; Ready to Ship onwards needs payment.
 */
export function OrderProgressCard({ order, onChanged }: { order: AdminOrder; onChanged: (order: AdminOrder, message: string) => void }) {
  const role = useAdminRole();
  const step = orderStep(order);
  const [target, setTarget] = useState<OrderStep | "">("");
  const [courierName, setCourierName] = useState(order.courierName ?? "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [busy, setBusy] = useState<"" | "step" | "tracking" | "cancel">("");
  const [error, setError] = useState("");

  const paid = order.paymentStatus === "PAID";
  // Made to order (custom 3D jerseys and team orders): packed once production is finished.
  const custom = order.items.some((item) => item.previewImageUrl || (item.productId && item.players?.length));
  const productionDone = !custom || order.productionStage === "READY" || order.productionStage === "PRODUCTION_COMPLETED";
  const trackingOpen = shippingOpen(step);
  const trackingChanged = courierName.trim() !== (order.courierName ?? "") || trackingNumber.trim() !== (order.trackingNumber ?? "");

  /** Why the order can't move to this step (null = it can). */
  // Semak sama ada langkah itu dibenarkan sekarang.
  function blocked(to: OrderStep): string | null {
    if (!step) return "Cancelled";
    if (to === step) return "Current step";
    if (to === "PENDING") return "Can't go back";
    if (step === "DELIVERED") return "Completed";
    // The customer confirms delivery ("Order received" on their order page).
    if (to === "DELIVERED") return "Customer confirms";
    if (stepIndex(to) < stepIndex(step) && stepIndex(to) < stepIndex("PROCESSING")) return "Can't go back";
    if (stepIndex(to) >= stepIndex("READY_TO_SHIP") && !paid) return "Not paid yet";
    if (stepIndex(to) >= stepIndex("READY_TO_SHIP") && !productionDone) return "Finish production first";
    if (to === "SHIPPED" && !(courierName.trim() && trackingNumber.trim())) return "Needs courier + tracking";
    return null;
  }

  const next = step && step !== "DELIVERED" ? ORDER_STEPS[stepIndex(step) + 1] : undefined;

  // Pindah pesanan ke langkah yang dipilih (dan simpan nombor tracking jika dihantar).
  async function move(to: OrderStep, mode: "step" | "tracking" = "step") {
    const token = localStorage.getItem("adminToken");
    if (!token) return setError("Admin session not found. Please sign in again.");
    setBusy(mode);
    setError("");
    try {
      const result = await updateOrderProgress(token, order.id, {
        step: to,
        ...(trackingOpen || to === "SHIPPED" || to === "READY_TO_SHIP" || to === "PROCESSING" ? { courierName: courierName.trim(), trackingNumber: trackingNumber.trim() } : {}),
      });
      setTarget("");
      setCourierName(result.data.courierName ?? "");
      setTrackingNumber(result.data.trackingNumber ?? "");
      onChanged(result.data, mode === "tracking" ? "Tracking details saved." : `Order moved to ${STEP_INFO[to].label}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the order.");
    } finally {
      setBusy("");
    }
  }

  // Batalkan pesanan.
  async function cancel() {
    if (!window.confirm(`Cancel order ${order.orderNumber}? Stock is returned and any open payment link is closed.`)) return;
    const token = localStorage.getItem("adminToken");
    if (!token) return setError("Admin session not found. Please sign in again.");
    setBusy("cancel");
    setError("");
    try {
      const result = await updateOrderStatus(token, order.id, "CANCELLED");
      onChanged({ ...order, ...result.data }, "Order cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel the order.");
    } finally {
      setBusy("");
    }
  }

  // Only Admins cancel orders (the server checks this too).
  const canCancel = role === "ADMIN" && (order.status === "PENDING" || order.status === "CONFIRMED") && order.shippingStatus === "NOT_SHIPPED";
  const designLocked = order.productionStage ? PRODUCTION_LOCKED.includes(order.productionStage) : false;

  return (
    <Card className="border-brand-strong/40">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Truck className="size-5" />
            Order Process &amp; Tracking
          </CardTitle>
          <StepSummary order={order} audience="office" />
        </div>
        {!paid && step && (
          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">Awaiting payment</span>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <OrderStepper order={order} audience="office" />

        {step && step !== "DELIVERED" && (
          <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 lg:flex-row lg:items-end">
            {next === "DELIVERED" && (
              <div className="flex flex-1 items-start gap-3 rounded-lg border border-dashed bg-background p-3 text-sm">
                <PackageCheck className="mt-0.5 size-5 shrink-0 text-brand-strong" />
                <span>
                  <span className="block font-medium">Waiting for the customer to confirm delivery</span>
                  <span className="text-xs text-muted-foreground">
                    They tap &quot;Order received&quot; on their order page once the parcel arrives. The order is then completed and they can review their items.
                  </span>
                </span>
              </div>
            )}
            {next && next !== "DELIVERED" && (
              <div className="flex-1 space-y-1.5">
                <p className="text-sm font-medium">Next step</p>
                <Button
                  className="w-full lg:w-auto"
                  disabled={!!busy || !!blocked(next)}
                  onClick={() => void move(next)}
                  title={blocked(next) ?? undefined}
                >
                  {busy === "step" && !target ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ArrowRight className="mr-2 size-4" />}
                  Mark as {STEP_INFO[next].label}
                </Button>
                {blocked(next) && <p className="text-xs text-muted-foreground">{blocked(next)}{blocked(next) === "Needs courier + tracking" ? ": fill them in below." : "."}</p>}
              </div>
            )}
            <div className="space-y-1.5 lg:w-72">
              <label htmlFor="order-step" className="text-sm font-medium">
                Or move to
              </label>
              <div className="flex gap-2">
                <select
                  id="order-step"
                  value={target}
                  onChange={(event) => setTarget(event.target.value as OrderStep)}
                  disabled={!!busy}
                  className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">Choose a step…</option>
                  {ORDER_STEPS.map((key) => (
                    <option key={key} value={key} disabled={!!blocked(key)}>
                      {STEP_INFO[key].label}
                      {blocked(key) && blocked(key) !== "Current step" ? ` (${blocked(key)})` : ""}
                      {key === step ? " (current)" : ""}
                    </option>
                  ))}
                </select>
                <Button variant="outline" disabled={!target || !!busy} onClick={() => target && void move(target)}>
                  {busy === "step" && target ? <Loader2 className="size-4 animate-spin" /> : "Update"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Shipping & tracking */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Shipping &amp; tracking</p>
            {!trackingOpen && step && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3.5" /> Available from Processing
              </span>
            )}
          </div>
          {!step ? null : !trackingOpen ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              Shipping &amp; tracking stay closed while the order is {STEP_INFO[step].label}. Move it to Processing to start preparing the parcel.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div className="space-y-1.5">
                  <label htmlFor="courier-name" className="text-xs font-medium text-muted-foreground">
                    Courier
                  </label>
                  <input
                    id="courier-name"
                    list="courier-options"
                    value={courierName}
                    onChange={(event) => setCourierName(event.target.value)}
                    placeholder="e.g. J&T Express"
                    maxLength={100}
                    disabled={!!busy || step === "DELIVERED"}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="tracking-number" className="text-xs font-medium text-muted-foreground">
                    Tracking number
                  </label>
                  <input
                    id="tracking-number"
                    value={trackingNumber}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                    placeholder="Enter tracking number"
                    maxLength={100}
                    disabled={!!busy || step === "DELIVERED"}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>
                {step !== "DELIVERED" && (
                  <Button variant="outline" disabled={!!busy || !trackingChanged || (step === "SHIPPED" && !(courierName.trim() && trackingNumber.trim()))} onClick={() => void move(step, "tracking")}>
                    {busy === "tracking" ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                    Save tracking
                  </Button>
                )}
              </div>
              <datalist id="courier-options">
                {COURIERS.map((courier) => (
                  <option key={courier} value={courier} />
                ))}
              </datalist>
              <TrackingPanel order={order} />
            </>
          )}
          {custom && step && !designLocked && stepIndex(step) < stepIndex("READY_TO_SHIP") && (
            <p className="text-xs text-muted-foreground">Custom jersey: move the design through production (Design &amp; production card) before it can be packed.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {canCancel && (
          <div className="flex justify-end border-t pt-4">
            <Button variant="outline" className="text-destructive hover:text-destructive" disabled={!!busy} onClick={() => void cancel()}>
              {busy === "cancel" ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Ban className="mr-2 size-4" />}
              Cancel order
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
