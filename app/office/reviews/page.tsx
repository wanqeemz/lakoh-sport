"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, Check, Home, Loader2, MessageSquareQuote, RefreshCw, Trash2, X } from "lucide-react";

import { CustomerAvatar } from "@/components/account/account-shell";
import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { Stars } from "@/components/reviews/stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deleteAdminReview,
  getAdminReviews,
  updateAdminReview,
  type AdminReview,
  type AdminReviewList,
  type ReviewStatus,
} from "@/lib/api/reviews";
import { cn } from "@/lib/utils";
import { ProductReviewsPanel } from "./product-reviews-panel";

const TABS: { value: ReviewStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ALL", label: "All" },
];

const STATUS_BADGE: Record<ReviewStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  APPROVED: "bg-brand/30 text-ink dark:bg-brand/15 dark:text-brand",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

const dateTime = (value: string) => new Date(value).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

// useSearchParams needs a Suspense boundary.
export default function OfficeReviewsPage() {
  return (
    <Suspense fallback={null}>
      <OfficeReviews />
    </Suspense>
  );
}

function OfficeReviews() {
  // Store reviews (one per customer, chosen for the Home page) or product reviews (?kind=product).
  const kind = useSearchParams().get("kind") === "product" ? "product" : "store";
  const [tab, setTab] = useState<ReviewStatus | "ALL">("PENDING");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<AdminReviewList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getAdminReviews(tab, page, controller.signal)
      .then((result) => {
        setList(result);
        setError("");
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load reviews");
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

  async function change(review: AdminReview, update: { status?: ReviewStatus; featured?: boolean }, message: string) {
    setBusy(review.id);
    setError("");
    setNotice("");
    try {
      await updateAdminReview(review.id, update);
      setNotice(message);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the review");
    } finally {
      setBusy(null);
    }
  }

  async function remove(review: AdminReview) {
    if (!window.confirm(`Delete the review from ${review.customer.name}? This cannot be undone.`)) return;
    setBusy(review.id);
    setError("");
    setNotice("");
    try {
      await deleteAdminReview(review.id);
      setNotice("Review deleted.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete the review");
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
          <h1 className="text-2xl font-bold tracking-tight">Customer Reviews</h1>
          <p className="text-sm text-muted-foreground">
            {kind === "store" ? "Approve reviews and choose up to 6 to show on the Home page." : "Ratings of the products customers received."}
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={reload}>
          {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh
        </Button>
      </div>

      <div role="tablist" aria-label="Review type" className="inline-flex rounded-lg border bg-muted/40 p-1">
        {([
          ["store", "Store reviews", "/office/reviews"],
          ["product", "Product reviews", "/office/reviews?kind=product"],
        ] as const).map(([value, label, href]) => (
          <Link
            key={value}
            href={href}
            role="tab"
            aria-selected={kind === value}
            className={cn(
              "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
              kind === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      {kind === "product" ? (
        <ProductReviewsPanel />
      ) : (
      <>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{notice}</p>}

      <Card>
        <CardHeader className="gap-4">
          <CardTitle className="flex items-center gap-2">
            <MessageSquareQuote className="size-5" /> Reviews
          </CardTitle>
          <div role="tablist" aria-label="Filter reviews" className="flex flex-wrap gap-2">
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
              <Loader2 className="mr-2 inline size-5 animate-spin" /> Loading reviews...
            </p>
          ) : !list?.data.length ? (
            <p className="py-10 text-center text-muted-foreground">{tab === "PENDING" ? "No reviews waiting for approval." : "No reviews here yet."}</p>
          ) : (
            <ul className={cn("space-y-3", loading && "opacity-60")}>
              {list.data.map((review) => (
                <li key={review.id} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <CustomerAvatar name={review.customer.name} avatarUrl={review.customer.avatarUrl} className="size-10 bg-ink text-ink-foreground" />
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          {review.customer.name}
                          {review.verified && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              <BadgeCheck className="size-3.5" /> Verified customer
                            </span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{review.customer.email} · {dateTime(review.updatedAt)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {review.featured && (
                        <Badge className="gap-1 bg-ink text-ink-foreground dark:bg-brand dark:text-brand-foreground">
                          <Home className="size-3" /> On Home page
                        </Badge>
                      )}
                      <Badge className={STATUS_BADGE[review.status]}>{review.status}</Badge>
                    </div>
                  </div>
                  <Stars rating={review.rating} className="mt-3" />
                  <p className="mt-2 whitespace-pre-line text-sm">{review.comment}</p>
                  <ReviewMediaStrip media={review.media ?? []} name={review.customer.name} className="mt-3" />
                  <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                    {review.status !== "APPROVED" && (
                      <Button size="sm" disabled={busy === review.id} onClick={() => change(review, { status: "APPROVED" }, "Review approved.")}>
                        <Check className="mr-1 size-4" /> Approve
                      </Button>
                    )}
                    {review.status === "APPROVED" && (
                      <Button
                        size="sm"
                        variant={review.featured ? "outline" : "default"}
                        disabled={busy === review.id}
                        onClick={() =>
                          change(review, { featured: !review.featured }, review.featured ? "Removed from the Home page." : "Now shown on the Home page.")
                        }
                      >
                        <Home className="mr-1 size-4" /> {review.featured ? "Remove from Home" : "Show on Home"}
                      </Button>
                    )}
                    {review.status !== "REJECTED" && (
                      <Button size="sm" variant="outline" disabled={busy === review.id} onClick={() => change(review, { status: "REJECTED" }, "Review rejected.")}>
                        <X className="mr-1 size-4" /> Reject
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={busy === review.id} onClick={() => remove(review)}>
                      <Trash2 className="mr-1 size-4" /> Delete
                    </Button>
                  </div>
                </li>
              ))}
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
      </>
      )}
    </div>
  );
}
