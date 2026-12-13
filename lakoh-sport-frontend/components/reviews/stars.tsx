"use client";
// Paparan bintang dan pemilih bintang (1-5).

import { useState } from "react";
import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

/** Read-only star rating, e.g. 4 of 5 filled. */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          aria-hidden
          className={cn("size-4", value <= Math.round(rating) ? "fill-brand-strong text-brand-strong" : "fill-transparent text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** Clickable 1-5 star picker (radio group, works with the keyboard). */
export function StarPicker({ value, onChange, disabled }: { value: number; onChange: (value: number) => void; disabled?: boolean }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="radiogroup" aria-label="Your rating" className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <label key={star} className={cn("cursor-pointer rounded-md p-0.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", disabled && "cursor-default")}>
            <input
              type="radio"
              name="rating"
              value={star}
              checked={value === star}
              disabled={disabled}
              onChange={() => onChange(star)}
              className="sr-only"
              aria-label={`${star} star${star > 1 ? "s" : ""} – ${LABELS[star]}`}
            />
            <Star
              aria-hidden
              onMouseEnter={() => !disabled && setHover(star)}
              className={cn(
                "size-8 transition-transform",
                !disabled && "hover:scale-110",
                star <= shown ? "fill-brand-strong text-brand-strong" : "fill-transparent text-muted-foreground/50"
              )}
            />
          </label>
        ))}
      </div>
      <span className="min-w-20 text-sm font-medium text-muted-foreground">{shown ? LABELS[shown] : "Tap a star"}</span>
    </div>
  );
}
