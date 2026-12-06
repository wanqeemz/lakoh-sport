"use client";
// ULASAN DALAM PESANAN: pelanggan beri bintang, ulasan dan gambar untuk setiap produk.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Shirt, Star, Trash2 } from "lucide-react";

import { ReviewMediaPicker } from "@/components/reviews/review-media-picker";
import { ReviewMediaStrip } from "@/components/reviews/review-media";
import { StarPicker, Stars } from "@/components/reviews/stars";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { assetUrl } from "@/lib/custom-jersey";
import { deleteProductReview, getOrderReviews, saveProductReview, type OrderReviewItem } from "@/lib/api/product-reviews";

const COMMENT_MAX = 1000;

/**
 * Order page, once the customer confirmed "Order received": rate each product
 * in the order (stars, a few words, photos). Reviews show on the product page.
 */
// Komponen senarai produk untuk diulas.
export function OrderReviews({ orderId }: { orderId: number }) {
  const [items, setItems] = useState<OrderReviewItem[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getOrderReviews(orderId, controller.signal)
      .then((list) => {
        setItems(list);
        // Opened from the "How were your items?" notification: go to the reviews.
        if (window.location.hash === "#reviews") {
          requestAnimationFrame(() => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }
      })
      .catch((err) => !controller.signal.aborted && setError(err instanceof Error ? err.message : "Unable to load your reviews"));
    return () => controller.abort();
  }, [orderId]);

  if (error) return null;
  if (items === null) {
    return <div className="mt-6 h-40 animate-pulse rounded-2xl border bg-background" />;
  }
  // Only custom jerseys in this order: nothing from the shop to rate.
  if (!items.length) return null;

  const done = items.filter((item) => item.review).length;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-6 scroll-mt-24 rounded-2xl border bg-background p-6 shadow-sm">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="reviews-title" className="flex items-center gap-2 text-lg font-semibold">
            <Star className="size-5 fill-brand-strong text-brand-strong" /> Rate your items
          </h2>
          <p className="text-sm text-muted-foreground">Your review shows on the product page with your first name, as a verified purchase.</p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
          {done} of {items.length} reviewed
        </span>
      </div>
      <ul className="space-y-4">
        {items.map((item) => (
          <li key={item.productId}>
            <ReviewItem
              orderId={orderId}
              item={item}
              onChange={(review) => setItems((list) => list?.map((entry) => (entry.productId === item.productId ? { ...entry, review } : entry)) ?? null)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

// Borang ulasan satu produk.
function ReviewItem({ orderId, item, onChange }: { orderId: number; item: OrderReviewItem; onChange: (review: OrderReviewItem["review"]) => void }) {
  const [editing, setEditing] = useState(!item.review);
  const [rating, setRating] = useState(item.review?.rating ?? 0);
  const [comment, setComment] = useState(item.review?.comment ?? "");
  const [media, setMedia] = useState<string[]>(item.review?.media ?? []);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const image = assetUrl(item.image);

  // Simpan ulasan.
  async function save() {
    if (!rating) return toast.add({ title: "Choose 1 to 5 stars", type: "error" });
    if (comment.trim().length < 3) return toast.add({ title: "Write a few words about it", type: "error" });
    setBusy(true);
    try {
      const result = await saveProductReview(orderId, item.productId, { rating, comment: comment.trim(), media });
      onChange(result.data);
      setEditing(false);
      toast.add({ title: result.message, type: "success" });
    } catch (error) {
      toast.add({ title: "Unable to save your review", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  // Padam ulasan.
  async function remove() {
    if (!window.confirm("Remove your review of this item?")) return;
    setBusy(true);
    try {
      await deleteProductReview(orderId, item.productId);
      onChange(null);
      setRating(0);
      setComment("");
      setMedia([]);
      setEditing(true);
      toast.add({ title: "Review removed", type: "success" });
    } catch (error) {
      toast.add({ title: "Unable to remove the review", description: error instanceof Error ? error.message : "Please try again.", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center gap-3">
        <Link href={`/products/${item.productId}`} className="size-14 shrink-0 overflow-hidden rounded-lg border bg-muted">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="size-full object-cover" />
          ) : (
            <Shirt className="m-auto mt-3.5 size-7 text-muted-foreground" />
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/products/${item.productId}`} className="block truncate font-medium hover:underline">
            {item.name}
          </Link>
          {item.variant && <p className="truncate text-xs text-muted-foreground">{item.variant}</p>}
        </div>
        {item.review && !editing && (
          <div className="flex shrink-0 gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Edit review" title="Edit" disabled={busy} onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
            </Button>
            <Button variant="outline" size="icon-sm" aria-label="Remove review" title="Remove" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => void remove()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            </Button>
          </div>
        )}
      </div>

      {item.review && !editing ? (
        <div className="mt-3 space-y-2">
          <Stars rating={item.review.rating} />
          <p className="whitespace-pre-line text-sm">{item.review.comment}</p>
          <ReviewMediaStrip media={item.review.media} name={item.name} />
          {item.review.hidden && <p className="text-xs text-muted-foreground">This review isn&apos;t shown on the product page.</p>}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <StarPicker value={rating} onChange={setRating} disabled={busy} />
          <div>
            <label htmlFor={`review-${item.productId}`} className="sr-only">
              Your review of {item.name}
            </label>
            <textarea
              id={`review-${item.productId}`}
              value={comment}
              onChange={(event) => setComment(event.target.value.slice(0, COMMENT_MAX))}
              rows={3}
              disabled={busy}
              placeholder="How's the fit, the fabric and the print?"
              className="w-full rounded-lg border bg-background p-3 text-sm"
            />
            <p className="text-right text-xs text-muted-foreground">
              {comment.length}/{COMMENT_MAX}
            </p>
          </div>
          <ReviewMediaPicker value={media} onChange={setMedia} onUploadingChange={setUploading} disabled={busy} />
          <div className="flex flex-wrap gap-2">
            <Button variant="brand" disabled={busy || uploading} onClick={() => void save()}>
              {busy && <Loader2 className="size-4 animate-spin" />} {item.review ? "Save changes" : "Post review"}
            </Button>
            {item.review && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setRating(item.review!.rating);
                  setComment(item.review!.comment);
                  setMedia(item.review!.media);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
