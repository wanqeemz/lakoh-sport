"use client";
// KAD PENGELUARAN JERSI: Office gerakkan jersi custom melalui peringkat pengeluaran.

import { useState } from "react";
import { CheckCircle2, Factory, Loader2, MessageSquareWarning, Search } from "lucide-react";

import { CustomJerseyProgress } from "@/components/orders/custom-jersey-progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { refreshNotifications } from "@/lib/api/notifications";
import { updateProductionStage, type AdminOrder } from "@/lib/api/admin-orders";
import { formatFlowTime, nextStage, PRODUCTION_LOCKED, STAGE_LABEL, type ProductionStage } from "@/lib/production";

const NEXT_ACTION: Partial<Record<ProductionStage, string>> = {
  DESIGN_UNDER_REVIEW: "Start design review",
  DESIGN_APPROVED: "Approve design",
  SENT_TO_PRODUCTION: "Send to production",
  IN_PRODUCTION: "Mark production in progress",
  PRODUCTION_COMPLETED: "Mark production completed",
  READY: "Mark ready for delivery / collection",
};

const ALL_STAGES = Object.keys(STAGE_LABEL) as ProductionStage[];

/**
 * Office > Order: move a custom jersey or team order through design review and
 * production. Every move notifies the customer (bell + email).
 */
export function ProductionCard({ order, onChanged }: { order: AdminOrder; onChanged: (message: string) => void }) {
  const [saving, setSaving] = useState<ProductionStage | null>(null);
  const [error, setError] = useState("");
  const [revising, setRevising] = useState(false);
  const [note, setNote] = useState("");
  const [otherStage, setOtherStage] = useState<ProductionStage | "">("");

  const stage = order.productionStage ?? null;
  const closed = order.status === "CANCELLED" || order.status === "COMPLETED";
  const paid = order.paymentStatus === "PAID";
  const reviewing = stage === "DESIGN_SUBMITTED" || stage === "DESIGN_UNDER_REVIEW" || stage === "REVISION_REQUESTED";
  const next = nextStage(stage);
  const designLocked = stage !== null && PRODUCTION_LOCKED.includes(stage);

  // Pindah ke peringkat pengeluaran yang dipilih.
  async function move(target: ProductionStage, message?: string) {
    if (saving) return;
    setSaving(target);
    setError("");
    try {
      const token = localStorage.getItem("adminToken");
      if (!token) throw new Error("Admin token not found. Please sign in again.");
      await updateProductionStage(token, order.id, target, message);
      setRevising(false);
      setNote("");
      setOtherStage("");
      refreshNotifications();
      onChanged(`Moved to "${STAGE_LABEL[target]}". The customer has been notified.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the production stage.");
    } finally {
      setSaving(null);
    }
  }

  const history = [...(order.stageHistory ?? [])].reverse();

  return (
    <Card className="border-brand-strong/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Factory className="size-5" /> Design &amp; Production
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {stage ? (
            <>
              Current stage: <span className="font-semibold text-foreground">{STAGE_LABEL[stage]}</span>
              {designLocked ? " · the customer can no longer edit the design." : ""}
            </>
          ) : paid ? (
            "Paid — waiting for the design to be submitted."
          ) : (
            "Design review starts once the order is paid."
          )}
        </p>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <CustomJerseyProgress order={order} />
        </div>

        <div className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

          {!paid || closed ? (
            <p className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
              {closed ? `This order is ${order.status.toLowerCase()}.` : "Nothing to do yet: the customer hasn't paid."}
            </p>
          ) : (
            <>
              {stage === "REVISION_REQUESTED" && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">Waiting for the customer to update the design.</p>
                  {order.productionNote && <p className="mt-1">You asked: {order.productionNote}</p>}
                </div>
              )}

              <div className="flex flex-col gap-2">
                {reviewing && stage !== "DESIGN_UNDER_REVIEW" && stage !== "REVISION_REQUESTED" && (
                  <Button variant="outline" disabled={Boolean(saving)} onClick={() => move("DESIGN_UNDER_REVIEW")}>
                    {saving === "DESIGN_UNDER_REVIEW" ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Search className="mr-2 size-4" />}
                    Start design review
                  </Button>
                )}
                {reviewing && (
                  <>
                    <Button disabled={Boolean(saving)} onClick={() => move("DESIGN_APPROVED")}>
                      {saving === "DESIGN_APPROVED" ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
                      {stage === "REVISION_REQUESTED" ? "Approve design anyway" : "Approve design"}
                    </Button>
                    {!revising && (
                      <Button variant="outline" disabled={Boolean(saving)} onClick={() => setRevising(true)}>
                        <MessageSquareWarning className="mr-2 size-4" />
                        {stage === "REVISION_REQUESTED" ? "Send another revision request" : "Request revision"}
                      </Button>
                    )}
                  </>
                )}
                {!reviewing && next && (
                  <Button disabled={Boolean(saving)} onClick={() => move(next)}>
                    {saving === next && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {NEXT_ACTION[next] ?? STAGE_LABEL[next]}
                  </Button>
                )}
              </div>

              {revising && (
                <form
                  className="space-y-2 rounded-xl border p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void move("REVISION_REQUESTED", note);
                  }}
                >
                  <Label htmlFor="revision-note">What should the customer change?</Label>
                  <textarea
                    id="revision-note"
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="e.g. The sponsor logo is too low resolution. Please upload a sharper PNG."
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">The customer gets this by email and in their notifications, and can then edit the design.</p>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={Boolean(saving) || note.trim().length < 5}>
                      {saving === "REVISION_REQUESTED" && <Loader2 className="mr-2 size-4 animate-spin" />}
                      Send revision request
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setRevising(false)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}

              <details className="rounded-xl border px-3 py-2 text-sm">
                <summary className="cursor-pointer font-medium text-muted-foreground">Set another stage</summary>
                <div className="mt-3 flex gap-2">
                  <select
                    aria-label="Production stage"
                    value={otherStage}
                    onChange={(event) => setOtherStage(event.target.value as ProductionStage)}
                    className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
                  >
                    <option value="">Choose a stage…</option>
                    {ALL_STAGES.filter((option) => option !== stage && option !== "REVISION_REQUESTED").map((option) => (
                      <option key={option} value={option}>{STAGE_LABEL[option]}</option>
                    ))}
                  </select>
                  <Button size="sm" variant="outline" disabled={!otherStage || Boolean(saving)} onClick={() => otherStage && move(otherStage)}>
                    Set
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">For corrections. Production stages need an approved design.</p>
              </details>
            </>
          )}

          {history.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">Stage history</p>
              <ul className="space-y-2 text-sm">
                {history.map((entry) => (
                  <li key={entry.id} className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">{STAGE_LABEL[entry.stage]}</span>
                      <span className="text-xs text-muted-foreground">{formatFlowTime(entry.createdAt)}</span>
                    </p>
                    {entry.note && <p className="mt-0.5 text-xs text-muted-foreground">{entry.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
