"use client";
// SUIS NOTIFIKASI PUSH (hidupkan notifikasi di telefon).

import { useEffect, useState } from "react";
import { BellOff, BellRing, Loader2, Share, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { disablePush, enablePush, getPushStatus, refreshPush, type PushAudience, type PushStatus } from "@/lib/push";
import { cn } from "@/lib/utils";

const TEXT: Record<Exclude<PushStatus, "loading">, string> = {
  unsupported: "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.",
  "needs-install": "On iPhone and iPad, add Lakoh Sport to your Home Screen first (Share › Add to Home Screen), then turn notifications on from the app.",
  unavailable: "Phone notifications work on the live website and the installed app.",
  blocked: "Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.",
  off: "Get updates on this phone or computer, even when Lakoh Sport isn't open.",
  on: "On for this device. You'll get updates here even when Lakoh Sport isn't open.",
};

const WHAT: Record<PushAudience, string> = {
  customer: "Orders, custom jerseys, pitch bookings and chat replies.",
  admin: "New orders, payments, bookings, reviews, designs and chat messages.",
};

/**
 * Turn phone notifications (web push) on or off for this device.
 * `panel`: full card (Profile › Notifications, Office › Settings).
 * `prompt`: one line in the bell, shown only while they're off.
 */
export function PushToggle({ audience, variant = "panel", className }: { audience: PushAudience; variant?: "panel" | "prompt"; className?: string }) {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getPushStatus()
      .then((next) => {
        if (!active) return;
        setStatus(next);
        // Keep the server's record of this device with whoever is signed in now.
        if (next === "on") void refreshPush(audience);
      })
      .catch(() => active && setStatus("unsupported"));
    return () => {
      active = false;
    };
  }, [audience]);

  // Hidupkan push.
  async function turnOn() {
    setBusy(true);
    try {
      await enablePush(audience);
      setStatus("on");
      toast.add({ title: "Notifications are on", description: "We sent a first one to this device.", type: "success" });
    } catch (error) {
      setStatus(await getPushStatus().catch(() => "off" as const));
      toast.add({ title: "Notifications are off", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  // Matikan push.
  async function turnOff() {
    setBusy(true);
    try {
      await disablePush(audience);
      setStatus("off");
      toast.add({ title: "Notifications are off for this device", type: "success" });
    } catch (error) {
      toast.add({ title: "Unable to turn notifications off", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (variant === "prompt") {
    if (status !== "off") return null;
    return (
      <div className={cn("flex items-center gap-2 border-t bg-muted/40 px-4 py-2.5 text-xs", className)}>
        <Smartphone className="size-4 shrink-0 text-brand-strong" />
        <span className="flex-1 text-muted-foreground">Get these on your phone too.</span>
        <Button size="xs" variant="brand" disabled={busy} onClick={turnOn}>
          {busy ? <Loader2 className="size-3 animate-spin" /> : "Turn on"}
        </Button>
      </div>
    );
  }

  const on = status === "on";
  const Icon = on ? BellRing : status === "blocked" ? BellOff : status === "needs-install" ? Share : Smartphone;

  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center", on ? "border-brand-strong/40 bg-brand/10" : "bg-muted/30", className)}>
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", on ? "bg-brand text-brand-foreground" : "bg-ink text-brand")}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Phone notifications</p>
        <p className="text-xs text-muted-foreground">
          {status === "loading" ? "Checking this device…" : TEXT[status]}
          {(status === "off" || on) && <span className="block">{WHAT[audience]}</span>}
        </p>
      </div>
      {(status === "off" || on) && (
        <Button
          size="sm"
          variant={on ? "outline" : "brand"}
          className="shrink-0 self-start sm:self-center"
          disabled={busy}
          onClick={on ? turnOff : turnOn}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {on ? "Turn off" : "Turn on"}
        </Button>
      )}
    </div>
  );
}
