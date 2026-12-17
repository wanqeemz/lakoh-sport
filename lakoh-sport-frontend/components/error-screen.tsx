"use client";
// PAPARAN RALAT: dipaparkan apabila satu halaman gagal, supaya seluruh laman tidak kosong.

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

const RELOADED_KEY = "lakoh-error-reload";
const RELOAD_AGAIN_MS = 60_000;

/** A tab left open across a deploy asks for page files that are gone: a reload gets the new ones. */
function isOldVersion(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || /loading (css )?chunk|failed to load chunk|dynamically imported module/i.test(error.message);
}

export function ErrorScreen({ error, retry, homeHref = "/", homeLabel = "Go to home" }: { error: unknown; retry: () => void; homeHref?: string; homeLabel?: string }) {
  useEffect(() => {
    console.error(error);
    if (!isOldVersion(error)) return;
    // Once a minute at most, so a file that is really missing can't reload forever.
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) < RELOAD_AGAIN_MS) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <TriangleAlert aria-hidden className="size-10 text-muted-foreground" />
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="max-w-sm text-sm text-muted-foreground">This page couldn&apos;t be shown. Try again, or reload the page if it keeps happening.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>
          <RotateCcw className="size-4" /> Try again
        </Button>
        <Button variant="outline" onClick={() => window.location.assign(homeHref)}>
          {homeLabel}
        </Button>
      </div>
    </main>
  );
}
