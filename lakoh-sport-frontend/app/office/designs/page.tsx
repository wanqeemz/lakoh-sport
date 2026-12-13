"use client";
// OFFICE - GALERI REKA BENTUK: lulus atau tolak reka bentuk yang dikongsi pelanggan.

import { useEffect, useState } from "react";
import { Check, Home, Loader2, Palette, RefreshCw, Shirt, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAdminSharedDesigns,
  reviewSharedDesign,
  type AdminSharedDesign,
  type AdminSharedDesignList,
  type ReviewedGalleryStatus,
} from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";
import { cn } from "@/lib/utils";

/** Office › Customer Designs: approve designs customers shared for the Home page gallery. */

const TABS: { value: ReviewedGalleryStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "On Home page" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ALL", label: "All" },
];

const STATUS_BADGE: Record<ReviewedGalleryStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  APPROVED: "bg-brand/30 text-ink dark:bg-brand/15 dark:text-brand",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

const dateTime = (value: string) => new Date(value).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

export default function OfficeDesignsPage() {
  const [tab, setTab] = useState<ReviewedGalleryStatus | "ALL">("PENDING");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<AdminSharedDesignList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  // Muat senarai reka bentuk yang menunggu semakan.
  useEffect(() => {
    const controller = new AbortController();
    getAdminSharedDesigns(tab, page, controller.signal)
      .then((result) => {
        setList(result);
        setError("");
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load designs");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tab, page, refresh]);

  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  // Lulus atau tolak satu reka bentuk.
  async function review(design: AdminSharedDesign, status: "APPROVED" | "REJECTED") {
    setBusy(design.id);
    setError("");
    setNotice("");
    try {
      await reviewSharedDesign(design.id, status);
      setNotice(status === "APPROVED" ? `“${design.name}” is now on the Home page.` : `“${design.name}” was rejected.`);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the design");
      reload();
    } finally {
      setBusy(null);
    }
  }

  const counts = list?.counts ?? {};
  const total = (counts.PENDING ?? 0) + (counts.APPROVED ?? 0) + (counts.REJECTED ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Designs</h1>
          <p className="text-sm text-muted-foreground">
            Customers share designs from My Designs. Approved ones are shown on the Home page (newest {list?.homeLimit ?? 12}).
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={reload}>
          {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh
        </Button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{notice}</p>}

      <Card>
        <CardHeader className="gap-4">
          <CardTitle className="flex items-center gap-2">
            <Palette className="size-5" /> Shared designs
          </CardTitle>
          <div role="tablist" aria-label="Filter designs" className="flex flex-wrap gap-2">
            {TABS.map((item) => {
              const count = item.value === "ALL" ? total : (counts[item.value] ?? 0);
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.value}
                  onClick={() => {
                    setTab(item.value);
                    setPage(1);
                    setLoading(true);
                  }}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    tab === item.value ? "border-ink bg-ink text-ink-foreground dark:border-brand dark:bg-brand dark:text-brand-foreground" : "hover:bg-muted"
                  )}
                >
                  {item.label}
                  <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">{count}</span>
                </button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent>
          {loading && !list ? (
            <p role="status" className="py-10 text-center text-muted-foreground">
              <Loader2 className="mr-2 inline size-5 animate-spin" /> Loading designs...
            </p>
          ) : !list?.data.length ? (
            <p className="py-10 text-center text-muted-foreground">{tab === "PENDING" ? "No designs waiting for approval." : "No designs here yet."}</p>
          ) : (
            <ul className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", loading && "opacity-60")}>
              {list.data.map((design) => {
                const preview = assetUrl(design.previewImageUrl);
                const status = design.galleryStatus as ReviewedGalleryStatus;
                return (
                  <li key={design.id} className="flex flex-col overflow-hidden rounded-xl border">
                    <a
                      href={preview ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="relative block aspect-[2/1] bg-gradient-to-b from-zinc-100 to-zinc-200"
                      title="Open the full image"
                    >
                      {preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={preview} alt={`Preview of ${design.name}`} className="size-full object-contain pt-4" />
                      ) : (
                        <Shirt className="absolute inset-0 m-auto size-10 text-zinc-400" />
                      )}
                      <Badge className={cn("absolute right-2 top-2", STATUS_BADGE[status])}>
                        {status === "APPROVED" ? (
                          <>
                            <Home className="size-3" /> On Home page
                          </>
                        ) : (
                          status
                        )}
                      </Badge>
                    </a>
                    <div className="flex flex-1 flex-col gap-3 p-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold" title={design.name}>{design.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {design.customer.name} · {design.customer.email}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {design.style ? `${styleLabel(design.style)} · ` : ""}Updated {dateTime(design.updatedAt)}
                        </p>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
                        {status !== "APPROVED" && (
                          <Button size="sm" disabled={busy === design.id} onClick={() => review(design, "APPROVED")}>
                            <Check className="mr-1 size-4" /> Approve
                          </Button>
                        )}
                        {status !== "REJECTED" && (
                          <Button size="sm" variant="outline" disabled={busy === design.id} onClick={() => review(design, "REJECTED")}>
                            <X className="mr-1 size-4" /> {status === "APPROVED" ? "Remove from Home" : "Reject"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {list && list.pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm">
              <span className="text-muted-foreground">
                Page {list.pagination.page} of {list.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => { setPage(page - 1); setLoading(true); }}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= list.pagination.totalPages || loading} onClick={() => { setPage(page + 1); setLoading(true); }}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
