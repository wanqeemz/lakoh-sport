"use client";
// Galeri kecil boleh leret pada kad produk.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";

import { isVideo } from "@/lib/media";
import { cn } from "@/lib/utils";

/**
 * Photos and videos of a shop card: swipe (phones) or the arrows (on hover)
 * move between them; dots show where you are. Videos play muted while shown.
 * Clicking a picture opens the product (`href`).
 */
export function CardGallery({ href, images, name, dimmed = false }: { href: string; images: string[]; name: string; dimmed?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = images.length > 1;

  // Swiping moves the track: follow it.
  useEffect(() => {
    const list = track.current;
    if (!list || !many) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setIndex(Math.round(list.scrollLeft / Math.max(1, list.clientWidth))));
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      list.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [many]);

  // Only the video in view plays (muted); the others wait.
  useEffect(() => {
    track.current?.querySelectorAll("video").forEach((video) => {
      if (Number(video.dataset.slide) === index) void video.play().catch(() => undefined);
      else video.pause();
    });
  }, [index]);

  function show(next: number) {
    const list = track.current;
    if (!list) return;
    const target = (next + images.length) % images.length;
    list.scrollTo({ left: target * list.clientWidth, behavior: "smooth" });
    setIndex(target);
  }

  return (
    <>
      <div ref={track} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {images.map((src, slide) => (
          <Link key={src} href={href} tabIndex={-1} aria-label={name} className="relative block h-full w-full shrink-0 snap-center overflow-hidden">
            {isVideo(src) ? (
              <>
                <video
                  src={src}
                  data-slide={slide}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-label={`${name}, video`}
                  className={cn("h-full w-full bg-ink object-cover", dimmed && "opacity-50 grayscale")}
                />
                <span className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-full bg-ink/75 px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-foreground">
                  <Play className="size-2.5 fill-current" /> Video
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt={slide === 0 ? name : `${name}, picture ${slide + 1}`}
                loading="lazy"
                draggable={false}
                className={cn("h-full w-full select-none object-cover transition-transform duration-500 group-hover:scale-105", dimmed && "opacity-50 grayscale")}
              />
            )}
          </Link>
        ))}
      </div>

      {many && (
        <>
          <button
            type="button"
            aria-label="Previous picture"
            onClick={() => show(index - 1)}
            className="absolute left-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground opacity-0 shadow transition-opacity hover:bg-ink focus-visible:opacity-100 group-hover:opacity-100 sm:flex"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Next picture"
            onClick={() => show(index + 1)}
            className="absolute right-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground opacity-0 shadow transition-opacity hover:bg-ink focus-visible:opacity-100 group-hover:opacity-100 sm:flex"
          >
            <ChevronRight className="size-4" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1">
            {images.map((src, dot) => (
              <span key={src} className={cn("h-1.5 rounded-full bg-white shadow transition-all", dot === index ? "w-4" : "w-1.5 opacity-60")} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
