"use client";
// BUTANG 'NOTIFY ME' untuk saiz yang kehabisan stok.

import { useEffect, useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";

import { toast } from "@/components/ui/toast";
import { addStockAlert, getStockAlerts, removeStockAlert, type StockAlertKey } from "@/lib/api/wishlist";
import { requireLogin, useCustomerSignedIn } from "@/lib/login-gate";
import { sizeLabel } from "@/lib/api/products";
import { cn } from "@/lib/utils";

const keyOf = (alert: StockAlertKey) => `${alert.color}|${alert.size}`;

/**
 * Under the size picker: sold-out sizes (of the chosen colour) the customer can
 * ask to hear about. Once one is back in stock they get a bell notification,
 * a phone notification and an email (sent by the backend scheduler).
 */
export function BackInStock({ productId, soldOut }: { productId: number; soldOut: StockAlertKey[] }) {
  const signedIn = useCustomerSignedIn();
  const [waiting, setWaiting] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    getStockAlerts(productId, controller.signal)
      .then((alerts) => setWaiting(new Set(alerts.map(keyOf))))
      .catch(() => undefined);
    return () => controller.abort();
  }, [productId, signedIn]);

  if (!soldOut.length) return null;

  // Hidupkan / matikan makluman untuk satu saiz.
  async function toggle(alert: StockAlertKey) {
    if (!requireLogin("get a message when this size is back")) return;
    const key = keyOf(alert);
    const on = waiting.has(key);
    setBusy(key);
    try {
      const message = on ? await removeStockAlert(productId, alert) : await addStockAlert(productId, alert);
      setWaiting((current) => {
        const next = new Set(current);
        if (on) next.delete(key);
        else next.add(key);
        return next;
      });
      toast.add({ title: message, description: on ? undefined : "You'll get a notification and an email.", type: "success" });
    } catch (error) {
      toast.add({ title: "Unable to update the alert", description: error instanceof Error ? error.message : undefined, type: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-dashed bg-muted/30 p-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Bell className="size-4 text-brand-strong" /> Sold out in your size?
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">Tap a size and we&apos;ll tell you when it&apos;s back.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {soldOut.map((alert) => {
          const key = keyOf(alert);
          const on = waiting.has(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              disabled={busy === key}
              onClick={() => void toggle(alert)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60",
                on ? "border-ink bg-ink text-ink-foreground" : "bg-card hover:border-ink"
              )}
            >
              {busy === key ? <Loader2 className="size-3.5 animate-spin" /> : on ? <BellRing className="size-3.5 text-brand" /> : <Bell className="size-3.5" />}
              {sizeLabel(alert.size)}
              {on && <span className="font-normal opacity-80">· we&apos;ll tell you</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
