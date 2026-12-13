"use client";
// PANEL ULASAN: Office papar, sembunyi atau padam ulasan pelanggan.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, RefreshCw, Shirt, Trash2 } from "lucide-react";

import { CustomerAvatar } from "@/components/account/account-shell";
import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { Stars } from "@/components/reviews/stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { assetUrl } from "@/lib/custom-jersey";
import {
  deleteAdminProductReview,
  getAdminProductReviews,
  setProductReviewHidden,
  type AdminProductReview,
  type AdminProductReviewList,
} from "@/lib/api/product-reviews";
import { cn } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "visible", label: "Shown" },
  { value: "hidden", label: "Hidden" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const dateTime = (value: string) => new Date(value).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

/**
 * Office › Reviews › Product reviews: ratings customers left on the products
 * they received. They go live at once (verified purchases); hide or delete here.
 */
export function ProductReviewsPanel() {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<AdminProductReviewList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  // Muat senarai ulasan.
  useEffect(() => {
    const controller = new AbortController();
    getAdminProductReviews(filter, page, controller.signal)
      .then((result) => {
        setList(result);
        setError("");
      })
      .catch((err) => !controller.signal.aborted && setError(err instanceof Error ? err.message : "Unable to load product reviews"))
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [filter, page, refresh]);

  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  // Sembunyi, papar atau padam satu ulasan.
  async function act(review: AdminProductReview, action: "hide" | "show" | "delete") {
    if (action === "delete" && !window.confirm(`Delete the review from ${review.customer.name}? This cannot be undone.`)) return;
    setBusy(review.id);
    setError("");
    setNotice("");
    try {
      if (action === "delete") await deleteAdminProductReview(review.id);
      else await setProductReviewHidden(review.id, action === "hide");
      setNotice(action === "delete" ? "Review deleted." : action === "hide" ? "Review hidden from the product page." : "Review shown on the product page again.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the review");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{notice}</p>}
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Shirt className="size-5" /> Product reviews
            </CardTitle>
            <Button variant="outline" size="sm" disabled={loading} onClick={reload}>
              {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Written by customers after they confirmed &quot;Order received&quot;. They show on the product page straight away; hide any that shouldn&apos;t.
          </p>
          <div role="tablist" aria-label="Filter product reviews" className="flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={filter === item.value}
                onClick={() => {
                  setFilter(item.value);
                  setPage(1);
                  setLoading(true);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  filter === item.value ? "border-ink bg-ink text-ink-foreground dark:border-brand dark:bg-brand dark:text-brand-foreground" : "hover:bg-muted"
                )}
              >
                {item.label}
                <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">{list?.counts[item.value] ?? 0}</span>
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {loading && !list ? (
            <p role="status" className="py-10 text-center text-muted-foreground">
              <Loader2 className="mr-2 inline size-5 animate-spin" /> Loading reviews...
            </p>
          ) : !list?.data.length ? (
            <p className="py-10 text-center text-muted-foreground">No product reviews here yet.</p>
          ) : (
            <ul className={cn("space-y-3", loading && "opacity-60")}>
              {list.data.map((review) => {
                const image = assetUrl(review.product.image);
                return (
                  <li key={review.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <CustomerAvatar name={review.customer.name} avatarUrl={review.customer.avatarUrl} className="size-10 bg-ink text-ink-foreground" />
                        <div className="min-w-0">
                          <p className="font-semibold">{review.customer.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {review.customer.email} · {dateTime(review.createdAt)}
                          </p>
                        </div>
                      </div>
                      {review.hidden ? <Badge variant="secondary">Hidden</Badge> : <Badge className="bg-brand/30 text-ink dark:bg-brand/15 dark:text-brand">Shown</Badge>}
                    </div>
                    <Link href={`/products/${review.product.id}`} target="_blank" className="mt-3 flex items-center gap-2 rounded-lg bg-muted/50 p-2 text-sm hover:bg-muted">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt="" className="size-9 rounded-md object-cover" />
                      ) : (
                        <Shirt className="size-5 text-muted-foreground" />
                      )}
                      <span className="min-w-0 flex-1 truncate font-medium">{review.product.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {review.variant ? `${review.variant} · ` : ""}
                        {review.order.orderNumber}
                      </span>
                    </Link>
                    <Stars rating={review.rating} className="mt-3" />
                    <p className="mt-2 whitespace-pre-line text-sm">{review.comment}</p>
                    <ReviewMediaStrip media={review.media} name={review.customer.name} className="mt-3" />
                    <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                      {review.hidden ? (
                        <Button size="sm" disabled={busy === review.id} onClick={() => void act(review, "show")}>
                          <Eye className="mr-1 size-4" /> Show on product page
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled={busy === review.id} onClick={() => void act(review, "hide")}>
                          <EyeOff className="mr-1 size-4" /> Hide
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={busy === review.id} onClick={() => void act(review, "delete")}>
                        <Trash2 className="mr-1 size-4" /> Delete
                      </Button>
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
