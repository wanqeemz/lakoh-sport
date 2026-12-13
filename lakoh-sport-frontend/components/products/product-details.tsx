"use client";
// Penerangan dan spesifikasi produk.

import { useState } from "react";
import { ChevronDown, FileText } from "lucide-react";

import { cn } from "@/lib/utils";

/** Longer than this (or more lines than this) starts folded, with "Read more". */
const FOLD_CHARS = 320;
const FOLD_LINES = 5;

/**
 * Product page, under the photos: the description (folded when long, so the
 * page stays tidy; "Read more" shows all of it) and the product's details.
 */
export function ProductDetails({ description, specs }: { description: string; specs: [string, string][] }) {
  const long = description.length > FOLD_CHARS || description.split("\n").length > FOLD_LINES;
  const [open, setOpen] = useState(false);
  const folded = long && !open;

  return (
    <section aria-labelledby="product-details" className="rounded-2xl border bg-card p-5 sm:p-6">
      <h2 id="product-details" className="flex items-center gap-2 font-heading text-xl font-bold uppercase tracking-wide">
        <FileText className="size-5 text-brand-strong" /> Product details
      </h2>

      <div className="relative mt-4">
        <p id="product-description" className={cn("whitespace-pre-line leading-7 text-muted-foreground", folded && "line-clamp-5")}>
          {description}
        </p>
        {folded && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent" />}
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="product-description"
          onClick={() => setOpen((value) => !value)}
          className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-strong hover:underline"
        >
          {open ? "Show less" : "Read more"}
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      )}

      {specs.length > 0 && (
        <dl className="mt-5 divide-y rounded-xl border text-sm">
          {specs.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
