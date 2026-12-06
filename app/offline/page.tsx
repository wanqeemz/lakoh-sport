// HALAMAN LUAR TALIAN: dipaparkan oleh PWA apabila tiada internet.
import type { Metadata } from "next";
import { WifiOff } from "lucide-react";

import { RetryButton } from "./retry-button";

export const metadata: Metadata = {
  title: "You're offline · Lakoh Sport",
  robots: { index: false },
};

/**
 * Shown by the service worker (public/sw.js) when a page can't load because
 * there is no internet and it wasn't saved on an earlier visit. Kept simple, with
 * no data from the server, so it is saved on install and always works.
 */
export default function OfflinePage() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-ink px-6 py-16 text-center text-ink-foreground">
      {/* Pitch lines */}
      <svg aria-hidden viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 -z-10 size-full text-white/[.04]">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="12" y="12" width="376" height="236" rx="6" />
          <line x1="200" y1="12" x2="200" y2="248" />
          <circle cx="200" cy="130" r="46" />
        </g>
      </svg>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-white.png" alt="Lakoh Sport" className="h-12 w-auto" />

      <span className="mt-10 flex size-16 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
        <WifiOff className="size-8 text-brand" />
      </span>
      <p className="mt-6 flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/70">
        <span aria-hidden className="h-[3px] w-8 bg-brand" />
        No connection
      </p>
      <h1 className="text-display mt-2 text-5xl font-extrabold sm:text-6xl">
        You&apos;re <span className="text-brand">offline.</span>
      </h1>
      <p className="mt-4 max-w-sm text-balance text-ink-muted">
        Check your Wi-Fi or mobile data, then try again. Pages you opened before may still work.
      </p>
      <RetryButton />
    </main>
  );
}
