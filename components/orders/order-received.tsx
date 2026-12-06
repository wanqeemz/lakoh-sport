"use client";
// KAD 'ORDER RECEIVED': pelanggan sahkan bungkusan telah diterima.

import { useState } from "react";
import { Loader2, PackageCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { confirmOrderReceived } from "@/lib/api/product-reviews";

/**
 * Shown while the order is Shipped: the customer confirms the parcel arrived.
 * That completes the order (the office can't) and opens the item reviews.
 */
export function OrderReceivedCard({ orderId, orderNumber, onReceived }: { orderId: number; orderNumber: string; onReceived: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Hantar pengesahan ke backend.
  async function confirm() {
    setBusy(true);
    try {
      const result = await confirmOrderReceived(orderId);
      setOpen(false);
      toast.add({ title: "Order received", description: `${result.message} You can now rate your items.`, type: "success" });
      onReceived();
    } catch (error) {
      toast.add({ title: "Unable to confirm", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 flex flex-col gap-4 rounded-2xl border-2 border-brand-strong/40 bg-brand/10 p-5 sm:flex-row sm:items-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground">
        <PackageCheck className="size-6" />
      </span>
      <div className="flex-1">
        <h2 className="font-semibold">Has your parcel arrived?</h2>
        <p className="text-sm text-muted-foreground">
          Once you&apos;ve got your items, tap <span className="font-medium text-foreground">Order received</span>. Then you can rate what you bought.
        </p>
      </div>
      <Button variant="brand" size="lg" className="shrink-0" onClick={() => setOpen(true)}>
        <PackageCheck className="size-4" /> Order received
      </Button>

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm you received order {orderNumber}?</DialogTitle>
            <DialogDescription>
              Only confirm once the parcel is in your hands and everything is there. This completes the order. If something is missing or wrong, message us
              in the chat first.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              Not yet
            </Button>
            <Button variant="brand" disabled={busy} onClick={() => void confirm()}>
              {busy && <Loader2 className="size-4 animate-spin" />} Yes, I received it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
