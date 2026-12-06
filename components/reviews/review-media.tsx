"use client";
// Jalur gambar/video ulasan.

import { useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { API_URL } from "@/lib/config";
import { isVideo } from "@/lib/media";
import { cn } from "@/lib/utils";

export const reviewMediaUrl = (url: string) => (/^(https?:|blob:)/.test(url) ? url : `${API_URL}${url}`);

/** A review's photos and videos as small thumbnails; tap one to view it full size. */
export function ReviewMediaStrip({ media, name, tone = "light", className }: { media: string[]; name: string; tone?: "light" | "dark"; className?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!media.length) return null;
  const current = open === null ? null : media[open];

  return (
    <>
      <ul className={cn("flex flex-wrap gap-2", className)} aria-label={`Photos and videos from ${name}`}>
        {media.map((url, index) => (
          <li key={url}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={`${isVideo(url) ? "Play video" : "View photo"} ${index + 1} of ${media.length}`}
              className={cn(
                "relative block size-16 overflow-hidden rounded-lg border bg-muted transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tone === "dark" && "border-white/15 bg-white/5"
              )}
            >
              {isVideo(url) ? (
                <>
                  <video src={reviewMediaUrl(url)} muted playsInline preload="metadata" tabIndex={-1} className="pointer-events-none h-full w-full bg-ink object-cover" />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex size-7 items-center justify-center rounded-full bg-ink/75 text-ink-foreground">
                      <Play className="ml-0.5 size-3.5 fill-current" />
                    </span>
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={reviewMediaUrl(url)} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={open !== null} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent className="max-w-[calc(100%-2rem)] gap-3 bg-ink p-3 text-ink-foreground ring-white/10 sm:max-w-3xl">
          <DialogTitle className="pr-10 text-sm font-medium">
            {name}&apos;s review · {open === null ? "" : `${open + 1} / ${media.length}`}
          </DialogTitle>
          {current && (
            <div className="relative flex aspect-square max-h-[75vh] w-full items-center justify-center overflow-hidden rounded-lg bg-black sm:aspect-video">
              {isVideo(current) ? (
                <video key={current} src={reviewMediaUrl(current)} controls autoPlay playsInline className="max-h-full max-w-full" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={reviewMediaUrl(current)} alt={`Photo ${open! + 1} from ${name}'s review`} className="max-h-full max-w-full object-contain" />
              )}
              {media.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous"
                    onClick={() => setOpen((open! - 1 + media.length) % media.length)}
                    className="absolute left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground hover:bg-ink"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next"
                    onClick={() => setOpen((open! + 1) % media.length)}
                    className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground hover:bg-ink"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
