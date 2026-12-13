"use client";
// Senarai ulasan yang ditulis oleh pelanggan.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Eye, EyeOff, Loader2, PenLine, Shirt } from "lucide-react";

import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { Stars } from "@/components/reviews/stars";
import { assetUrl } from "@/lib/custom-jersey";
import { getMyProductReviews, type MyProductReviews as Data } from "@/lib/api/product-reviews";

const dateFormat = new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric" });

function Thumb({ image, name }: { image: string | null; name: string }) {
  const src = assetUrl(image);
  return (
    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- product images come from the API server
        <img src={src} alt={name} className="size-full object-cover" />
      ) : (
        <Shirt aria-hidden className="size-6 text-muted-foreground" />
      )}
    </div>
  );
}

/**
 * Profile › My Reviews: every product review the
 * customer wrote, plus received items still waiting for a rating. Reviews are
 * written and edited on the order page (they belong to an order).
 */
export function MyProductReviews() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getMyProductReviews(controller.signal)
      .then(setData)
      .catch((err) => !controller.signal.aborted && setError(err instanceof Error ? err.message : "Unable to load your product reviews"));
    return () => controller.abort();
  }, []);

  return (
    <div className="space-y-8">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : !data ? (
        <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your product reviews...
        </p>
      ) : (
        <>
          {data.toReview.length > 0 && (
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                Waiting for your review
                <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-brand-foreground">{data.toReview.length}</span>
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2">
                {data.toReview.map((item) => (
                  <li key={`${item.order.id}-${item.productId}`} className="flex items-center gap-3 rounded-xl border border-dashed p-3">
                    <Thumb image={item.image} name={item.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      {item.variant && <p className="truncate text-xs text-muted-foreground">{item.variant}</p>}
                      <p className="truncate font-mono text-xs text-muted-foreground">{item.order.orderNumber}</p>
                      <Link
                        href={`/orders/${item.order.id}#reviews`}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-strong hover:underline"
                      >
                        <PenLine className="size-3.5" /> Write a review
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.reviews.length > 0 ? (
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                Reviewed
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{data.reviews.length}</span>
              </h3>
              <ul className="divide-y">
                {data.reviews.map((review) => (
                  <li key={review.id} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                    <Thumb image={review.product.image} name={review.product.name} />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link href={`/products/${review.product.id}`} className="font-medium hover:underline">
                            {review.product.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {review.variant ? `${review.variant} · ` : ""}
                            <span className="font-mono">{review.order.orderNumber}</span> · {dateFormat.format(new Date(review.updatedAt))}
                          </p>
                        </div>
                        {review.hidden ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/5 px-2.5 py-0.5 text-xs font-medium text-destructive">
                            <EyeOff className="size-3.5" /> Hidden by our team
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-brand-strong/30 bg-brand/15 px-2.5 py-0.5 text-xs font-medium">
                            <Eye className="size-3.5" /> On the product page
                          </span>
                        )}
                      </div>
                      <Stars rating={review.rating} />
                      <p className="line-clamp-3 whitespace-pre-line text-sm">{review.comment}</p>
                      {review.media.length > 0 && <ReviewMediaStrip media={review.media} name={review.product.name} />}
                      <Link
                        href={`/orders/${review.order.id}#reviews`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Edit on the order page <ArrowUpRight className="size-3.5" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            data.toReview.length === 0 && (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
                <p>You haven&apos;t reviewed any products yet.</p>
                <p className="mt-1">
                  Once an order arrives, tap <span className="font-medium text-foreground">Order received</span> on the order page and rate your items.
                </p>
                <Link href="/profile/orders" className="mt-3 inline-flex items-center gap-1 font-semibold text-foreground hover:underline">
                  My orders <ArrowUpRight className="size-4" />
                </Link>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
