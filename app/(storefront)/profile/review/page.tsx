"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, EyeOff, Loader2, MessageSquareQuote, Trash2 } from "lucide-react";

import { AccountPanel, Feedback } from "@/components/account/account-shell";
import { StarPicker } from "@/components/reviews/stars";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { deleteMyReview, getMyReview, ReviewError, saveMyReview, type MyReview } from "@/lib/api/reviews";

const COMMENT_MAX = 1000;

const STATUS = {
  PENDING: { icon: Clock, label: "Waiting for approval", text: "Our team will check your review soon. Approved reviews may be shown on the Home page.", tone: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300" },
  APPROVED: { icon: CheckCircle2, label: "Published", text: "Thank you! Your review is approved.", tone: "border-brand-strong/30 bg-brand/15 text-foreground" },
  REJECTED: { icon: EyeOff, label: "Not published", text: "This review wasn't published. You can edit it and send it again.", tone: "border-destructive/30 bg-destructive/5 text-destructive" },
} as const;

export default function MyReviewPage() {
  const router = useRouter();
  const [review, setReview] = useState<MyReview | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function handleError(err: unknown, fallback: string) {
    if (err instanceof ReviewError && err.status === 401) {
      router.replace("/login?redirect=/profile/review");
      return;
    }
    setError(err instanceof Error ? err.message : fallback);
  }

  useEffect(() => {
    const controller = new AbortController();
    getMyReview(controller.signal)
      .then((data) => {
        setReview(data);
        if (data) {
          setRating(data.rating);
          setComment(data.comment);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) handleError(err, "Unable to load your review");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");
    if (!rating) return setError("Choose a star rating.");
    if (comment.trim().length < 10) return setError("Write at least 10 characters.");
    setSaving(true);
    try {
      const result = await saveMyReview(rating, comment.trim());
      setReview(result.data);
      setSuccess(result.message);
    } catch (err) {
      handleError(err, "Unable to save your review");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving || !window.confirm("Remove your review?")) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await deleteMyReview();
      setReview(null);
      setRating(0);
      setComment("");
      setSuccess("Your review has been removed.");
    } catch (err) {
      handleError(err, "Unable to remove your review");
    } finally {
      setSaving(false);
    }
  }

  const status = review ? STATUS[review.status] : null;
  const changed = !review || review.rating !== rating || review.comment !== comment.trim();

  return (
    <AccountPanel title="My Review" description="Tell other teams about your experience with Lakoh Sport.">
      {loading ? (
        <p role="status" className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your review...
        </p>
      ) : (
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_220px]">
          <form className="space-y-6" onSubmit={save}>
            {status && (
              <div role="status" className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${status.tone}`}>
                <status.icon className="mt-0.5 size-5 shrink-0" />
                <div>
                  <p className="font-semibold">{status.label}</p>
                  <p className="mt-0.5 opacity-90">{status.text}</p>
                </div>
              </div>
            )}

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Your rating</legend>
              <StarPicker value={rating} onChange={setRating} disabled={saving} />
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="review-comment">Your comment</Label>
              <textarea
                id="review-comment"
                rows={6}
                maxLength={COMMENT_MAX}
                disabled={saving}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="How was the jersey quality, the design process or your pitch booking?"
                className="w-full rounded-xl border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-right text-xs text-muted-foreground">
                {comment.length}/{COMMENT_MAX}
              </p>
            </div>

            <Feedback error={error} success={success} />

            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="brand" size="lg" className="px-6" disabled={saving || !changed}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {review ? "Update review" : "Submit review"}
              </Button>
              {review && (
                <Button type="button" variant="outline" size="lg" disabled={saving} onClick={remove}>
                  <Trash2 className="size-4" /> Remove
                </Button>
              )}
            </div>
            {review && <p className="text-xs text-muted-foreground">Editing your review sends it for approval again.</p>}
          </form>

          <div className="h-fit rounded-xl bg-muted/60 p-5 text-sm">
            <MessageSquareQuote className="mb-3 size-7 text-brand-strong" />
            <p className="font-semibold">Good to know</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
              <li>Only your first name and picture are shown.</li>
              <li>Customers with a paid order get a “Verified customer” badge.</li>
              <li>Our team checks each review before it is published.</li>
            </ul>
          </div>
        </div>
      )}
    </AccountPanel>
  );
}
