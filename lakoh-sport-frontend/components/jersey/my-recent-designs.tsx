"use client";
// Reka bentuk terkini pelanggan (dipaparkan di halaman designer).

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus, Shirt } from "lucide-react";

import { getSavedDesigns, type SavedDesignSummary } from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";
import { CUSTOMER_TOKEN_EVENT } from "@/lib/login-gate";
import { Reveal } from "@/components/motion/reveal";

const SHOWN = 4;

function subscribeToken(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CUSTOMER_TOKEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CUSTOMER_TOKEN_EVENT, onChange);
  };
}
function readToken(): string | null {
  try {
    return localStorage.getItem("customerToken");
  } catch {
    return null;
  }
}

const updated = (value: string) => {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" });
};

/**
 * Home page, signed-in customers only: their latest saved designs (profile ›
 * My Designs), to pick up where they left off. Private: nobody else sees them.
 * Hidden when signed out or nothing is saved.
 */
// Komponen senarai reka bentuk terkini.
export function MyRecentDesigns() {
  const token = useSyncExternalStore(subscribeToken, readToken, () => null);
  const [result, setResult] = useState<{ token: string; designs: SavedDesignSummary[]; total: number } | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getSavedDesigns(token, controller.signal)
      .then((list) => setResult({ token, designs: list.data.slice(0, SHOWN), total: list.data.length }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [token]);

  // Only this customer's list (a sign-out or another account hides the old one).
  if (!token || !result || result.token !== token || !result.designs.length) return null;
  const { designs, total } = result;

  return (
    <section aria-labelledby="my-recent-designs" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 flex items-center gap-3 text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">
            <span aria-hidden className="h-[3px] w-8 bg-brand" />
            Lakoh Sublimation
          </p>
          <h2 id="my-recent-designs" className="text-display text-4xl font-extrabold sm:text-5xl">
            Your designs.
          </h2>
        </div>
        <Link
          href="/profile/designs"
          className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-ink hover:text-ink-foreground"
        >
          {total > SHOWN ? `See all ${total}` : "My Designs"} <ArrowUpRight className="size-4" />
        </Link>
      </div>

      <Reveal as="ul" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" stagger=":scope > li">
        {designs.map((design) => {
          const preview = assetUrl(design.previewImageUrl);
          return (
            <li key={design.id}>
              <Link
                href={`/jersey-designer?design=${design.id}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-md"
              >
                <span className="relative block aspect-[2/1] overflow-hidden bg-gradient-to-b from-zinc-100 to-zinc-200">
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt={`Preview of ${design.name}`}
                      loading="lazy"
                      className="size-full object-contain pt-2 transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <Shirt className="absolute inset-0 m-auto size-10 text-zinc-400" />
                  )}
                </span>
                <span className="flex flex-1 flex-col gap-0.5 p-3">
                  <span className="truncate text-sm font-semibold" title={design.name}>
                    {design.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {design.style ? `${styleLabel(design.style)} · ` : ""}
                    {updated(design.updatedAt)}
                  </span>
                  <span className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-semibold text-brand-strong">
                    Continue designing <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {designs.length < SHOWN && (
          <li>
            <Link
              href="/jersey-designer"
              className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-sm font-medium text-muted-foreground transition-colors hover:border-ink/40 hover:text-foreground"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                <Plus className="size-5" />
              </span>
              New design
            </Link>
          </li>
        )}
      </Reveal>
    </section>
  );
}
