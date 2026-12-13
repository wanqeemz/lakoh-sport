"use client";
// ULASAN TERBAIK di laman utama.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Quote } from "lucide-react";

import { CustomerAvatar } from "@/components/account/account-shell";
import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { Stars } from "@/components/reviews/stars";
import { getReviewHighlights, type ReviewHighlights } from "@/lib/api/product-reviews";
import { Reveal } from "@/components/motion/reveal";

const monthYear = (value: string) => new Date(value).toLocaleDateString("en-MY", { month: "short", year: "numeric" });

/** Home page "What teams say": the best product reviews (4★–5★ verified purchases) and the overall rating. */
export function HomeReviews() {
  const [summary, setSummary] = useState<ReviewHighlights | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // If reviews can't load, the section simply stays hidden.
    getReviewHighlights(controller.signal).then(setSummary).catch(() => {});
    return () => controller.abort();
  }, []);

  if (!summary) return null;
  const { reviews, average, count } = summary;

  return (
    <section aria-labelledby="reviews-title" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
      <div className="mb-9 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.24em] text-brand-strong">From the stands</p>
          <h2 id="reviews-title" className="text-display text-5xl font-extrabold sm:text-6xl">
            What teams say.
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {average !== null && count > 0 && (
            <div className="flex items-center gap-3">
              <span className="font-heading text-5xl font-extrabold leading-none">{average.toFixed(1)}</span>
              <div>
                <Stars rating={average} />
                <p className="mt-1 text-xs text-muted-foreground">
                  from {count} review{count === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          )}
          <Link
            href="/profile/orders"
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-ink hover:text-ink-foreground dark:hover:bg-brand dark:hover:text-brand-foreground"
          >
            Rate your orders <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </div>

      {reviews.length === 0 ? (
        <div className="rounded-3xl border border-dashed bg-card px-6 py-12 text-center">
          <Quote className="mx-auto mb-3 size-8 text-brand-strong" />
          <p className="font-medium">No reviews to show yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Received your kit? Rate it from My Orders and be the first to share how it went.</p>
        </div>
      ) : (
        <Reveal as="ul" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" stagger=":scope > li">
          {reviews.map((review, index) => (
            <li
              key={review.id}
              className={
                index === 0
                  ? "bg-stadium relative flex flex-col overflow-hidden rounded-3xl p-6 text-ink-foreground ring-1 ring-white/10"
                  : "relative flex flex-col overflow-hidden rounded-3xl border bg-card p-6"
              }
            >
              <Quote aria-hidden className={`absolute right-5 top-5 size-12 rotate-180 ${index === 0 ? "text-brand/25" : "text-brand-strong/20"}`} />
              <Stars rating={review.rating} />
              <Link
                href={`/products/${review.product.id}`}
                className={`mt-3 w-fit max-w-[85%] truncate text-xs font-semibold uppercase tracking-wide hover:underline ${index === 0 ? "text-brand" : "text-brand-strong"}`}
              >
                {review.product.name}
              </Link>
              <blockquote className="mt-2 flex-1 text-[15px] leading-7">“{review.comment}”</blockquote>
              <ReviewMediaStrip media={review.media ?? []} name={review.name} tone={index === 0 ? "dark" : "light"} className="mt-4" />
              <div className={`mt-6 flex items-center gap-3 border-t pt-4 ${index === 0 ? "border-white/10" : ""}`}>
                <CustomerAvatar name={review.name} avatarUrl={review.avatarUrl} className="size-10 bg-brand text-sm text-brand-foreground" />
                <div className="min-w-0">
                  <p className="font-semibold">{review.name}</p>
                  <p className={`flex flex-wrap items-center gap-x-2 text-xs ${index === 0 ? "text-ink-muted" : "text-muted-foreground"}`}>
                    <span className={`inline-flex items-center gap-1 font-medium ${index === 0 ? "text-brand" : "text-emerald-600 dark:text-emerald-400"}`}>
                      <BadgeCheck className="size-3.5" /> Verified purchase
                    </span>
                    <span>{monthYear(review.createdAt)}</span>
                  </p>
                </div>
              </div>
            </li>
          ))}
        </Reveal>
      )}
    </section>
  );
}
