"use client";
// Panel sisi senarai reka bentuk tersimpan dalam designer.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Globe, Loader2, Plus, Shirt, Users } from "lucide-react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { getSavedDesigns, type SavedDesignSummary } from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";
import { cn } from "@/lib/utils";

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

/**
 * Designer: the customer's saved designs (profile › My Designs) in a side panel,
 * to look through them and open another one without leaving the designer.
 */
export function SavedDesignsSheet({
  open,
  onOpenChange,
  token,
  currentId,
  unsavedWarning,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  /** The saved design open in the designer now, if any. */
  currentId?: number;
  /** Shown when opening another design would leave changes that aren't saved. */
  unsavedWarning?: string | null;
}) {
  const [designs, setDesigns] = useState<SavedDesignSummary[] | null>(null);
  const [error, setError] = useState("");

  // Load each time the panel opens, so a design saved a moment ago is in the list.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    getSavedDesigns(token, controller.signal)
      .then((result) => {
        setDesigns(result.data);
        setError("");
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load your designs");
      });
    return () => controller.abort();
  }, [open, token]);

  function confirmLeave(event: React.MouseEvent) {
    if (unsavedWarning && !window.confirm(unsavedWarning)) event.preventDefault();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle>My saved designs</SheetTitle>
          <SheetDescription>Open a design to keep working on it. Your saved copy only changes when you click Save design.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          ) : designs === null ? (
            <p role="status" className="py-10 text-center text-muted-foreground">
              <Loader2 className="mr-2 inline size-5 animate-spin" /> Loading your designs...
            </p>
          ) : designs.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-brand/20">
                <Shirt className="size-6 text-brand-strong" />
              </span>
              <p className="mt-3 font-semibold">No saved designs yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                Click <span className="font-medium text-foreground">Save to My Designs</span> to keep this jersey and come back to it any time.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {designs.map((design) => {
                const preview = assetUrl(design.previewImageUrl);
                const current = design.id === currentId;
                return (
                  <li key={design.id}>
                    <Link
                      href={`/jersey-designer?design=${design.id}`}
                      onClick={(event) => {
                        if (current) {
                          event.preventDefault();
                          onOpenChange(false);
                          return;
                        }
                        confirmLeave(event);
                      }}
                      aria-current={current ? "true" : undefined}
                      className={cn(
                        "group flex gap-3 rounded-xl border bg-card p-2 transition-colors hover:border-ink/40 hover:bg-muted/40",
                        current && "border-brand-strong ring-1 ring-brand-strong"
                      )}
                    >
                      <span className="relative block aspect-[2/1] w-36 shrink-0 overflow-hidden rounded-lg bg-gradient-to-b from-zinc-100 to-zinc-200">
                        {preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={preview} alt="" className="size-full object-contain pt-1.5 transition-transform group-hover:scale-105" />
                        ) : (
                          <Shirt className="absolute inset-0 m-auto size-8 text-zinc-400" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 py-0.5">
                        <span className="block truncate text-sm font-semibold" title={design.name}>
                          {design.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {design.style ? styleLabel(design.style) : "Jersey"}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Users className="size-3" /> {design.playerCount} · {formatDate(design.updatedAt)}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          {current && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand/25 px-2 py-0.5 text-[11px] font-medium">
                              <Check className="size-3" /> Open now
                            </span>
                          )}
                          {design.galleryStatus === "APPROVED" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                              <Globe className="size-3" /> On Home page
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t p-4 text-sm">
          <Link href="/profile/designs" className="font-medium underline-offset-4 hover:underline" onClick={confirmLeave}>
            Manage in My Designs
          </Link>
          <Link
            href="/jersey-designer"
            onClick={confirmLeave}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium hover:bg-muted"
          >
            <Plus className="size-4" /> New design
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
