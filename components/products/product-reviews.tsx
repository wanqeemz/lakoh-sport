"use client";
// ULASAN PRODUK di halaman produk (purata bintang dan senarai ulasan).

import { useEffect, useState } from "react";
import { BadgeCheck, Loader2, MessageSquareQuote } from "lucide-react";

import { CustomerAvatar } from "@/components/account/account-shell";
import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { Stars } from "@/components/reviews/stars";
import { Button } from "@/components/ui/button";
import { getProductReviews, type ProductReview, type ReviewSummaryCounts } from "@/lib/api/product-reviews";
import { Reveal } from "@/components/motion/reveal";

const date = (value: string) => new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

/** Product page: what buyers say (only customers who received the item can write one). */
export function ProductReviews({ productId }: { productId: number }) {
  const [summary, setSummary] = useState<ReviewSummaryCounts | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getProductReviews(productId, 1, controller.signal)
      .then((result) => {
        setSummary(result.summary);
        setReviews(result.reviews);
        setTotalPages(result.pagination.totalPages);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [productId]);

  // Muat lebih banyak ulasan.
  async function more() {
    setLoadingMore(true);
    try {
      const result = await getProductReviews(productId, page + 1);
      setReviews((list) => [...list, ...result.reviews]);
      setPage(page + 1);
      setTotalPages(result.pagination.totalPages);
    } finally {
      setLoadingMore(false);
    }
  }

  if (!summary) return null;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-16 scroll-mt-24">
      <p className="mb-1 flex items-center gap-3 text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">
        <span aria-hidden className="h-[3px] w-8 bg-brand" /> Verified buyers
      </p>
      <h2 id="reviews-title" className="text-display text-4xl font-extrabold sm:text-5xl">
        Reviews.
      </h2>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        {/* Summary */}
        <div className="self-start rounded-2xl border bg-card p-5">
          {summary.count ? (
            <>
              <div className="flex items-end gap-3">
                <span className="font-heading text-6xl font-extrabold leading-none">{summary.average?.toFixed(1)}</span>
                <div className="pb-1">
                  <Stars rating={summary.average ?? 0} />
                  <p className="text-sm text-muted-foreground">
                    {summary.count} review{summary.count === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <ul className="mt-5 space-y-1.5" aria-label="Ratings">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = summary.breakdown[String(star)] ?? 0;
                  const share = summary.count ? (count / summary.count) * 100 : 0;
                  return (
                    <li key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-6 tabular-nums text-muted-foreground">{star}★</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-brand-strong" style={{ width: `${share}%` }} />
                      </span>
                      <span className="w-6 text-right tabular-nums text-muted-foreground">{count}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="text-center">
              <MessageSquareQuote className="mx-auto size-9 text-muted-foreground/50" />
              <p className="mt-2 font-medium">No reviews yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Customers who buy this can rate it once their order arrives.</p>
            </div>
          )}
        </div>

        {/* Reviews */}
        {reviews.length > 0 && (
          <div>
            <Reveal as="ul" className="space-y-3" stagger=":scope > li" y={20} watch={reviews.length}>
              {reviews.map((review) => (
                <li key={review.id} className="rounded-2xl border bg-card p-5">
                  <div className="flex items-center gap-3">
                    <CustomerAvatar name={review.name} avatarUrl={review.avatarUrl} className="size-10 bg-ink text-ink-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 font-semibold">
                        {review.name}
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <BadgeCheck className="size-3.5" /> Verified purchase
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {date(review.createdAt)}
                        {review.variant ? ` · ${review.variant}` : ""}
                      </p>
                    </div>
                    <Stars rating={review.rating} className="shrink-0" />
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm leading-6">{review.comment}</p>
                  <ReviewMediaStrip media={review.media} name={review.name} className="mt-3" />
                </li>
              ))}
            </Reveal>
            {page < totalPages && (
              <Button variant="outline" className="mt-4 w-full" disabled={loadingMore} onClick={() => void more()}>
                {loadingMore && <Loader2 className="size-4 animate-spin" />} Show more reviews
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
