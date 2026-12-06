"use client";
// GALERI GAMBAR PRODUK: gambar utama, leret dan gambar kecil.

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Play } from "lucide-react";

import { isVideo } from "@/lib/media";
import { cn } from "@/lib/utils";
import { defaultColor, usePickedColor } from "@/lib/store/product-color";
import type { ProductColor } from "@/lib/types/product";

/**
 * Product photos and videos, Shopee style: swipe (phones) or arrows / arrow
 * keys (desktop) through them, with thumbnails underneath (click or hover to
 * show one). Videos play with their own controls and pause when another slide
 * is shown. A single picture shows on its own, like before.
 */
// Komponen galeri.
export function ProductGallery({ images, name, badge, soldOut }: { images: string[]; name: string; badge: string; soldOut: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = images.length > 1;

  function show(next: number, smooth = true) {
    const list = track.current;
    if (!list || !images.length) return;
    const target = (next + images.length) % images.length;
    list.scrollTo({ left: target * list.clientWidth, behavior: smooth ? "smooth" : "auto" });
    setIndex(target);
  }

  // Swiping moves the track: follow it.
  useEffect(() => {
    const list = track.current;
    if (!list) return;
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
  }, []);

  // Only the slide in view may play.
  useEffect(() => {
    track.current?.querySelectorAll("video").forEach((video) => {
      if (Number(video.dataset.slide) !== index && !video.paused) video.pause();
    });
  }, [index]);

  // Keep the active thumbnail in view.
  useEffect(() => {
    const active = thumbs.current?.children[index] as HTMLElement | undefined;
    active?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [index]);

  return (
    <div className="space-y-3">
      <div
        className="group relative aspect-square overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_50%_40%,#ffffff_0%,#ffffff_45%,oklch(0.95_0.03_125)_100%)] shadow-sm"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") show(index - 1);
          if (event.key === "ArrowRight") show(index + 1);
        }}
      >
        {/* Pitch lines behind the product */}
        <div aria-hidden className="pointer-events-none absolute inset-6 rounded-2xl border border-ink/[.05]">
          <div className="absolute inset-x-0 top-1/2 border-t border-ink/[.05]" />
          <div className="absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/[.05]" />
        </div>

        {images.length ? (
          <div
            ref={track}
            tabIndex={many ? 0 : -1}
            aria-roledescription={many ? "carousel" : undefined}
            aria-label={many ? `${name} photos and videos` : undefined}
            className="no-scrollbar relative flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain outline-none"
          >
            {images.map((src, slide) => (
              <div key={src} className="h-full w-full shrink-0 snap-center" aria-roledescription={many ? "slide" : undefined} aria-label={many ? `${slide + 1} of ${images.length}` : undefined}>
                {isVideo(src) ? (
                  <div className="flex h-full w-full items-center justify-center bg-ink">
                    <video
                      src={src}
                      data-slide={slide}
                      controls
                      playsInline
                      preload="metadata"
                      aria-label={`${name}, video ${slide + 1}`}
                      className="max-h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="relative h-full w-full overflow-hidden">
                    {/* The photo fills the whole frame (as on the shop cards). */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={slide === 0 ? name : `${name}, picture ${slide + 1}`}
                      loading={slide === 0 ? "eager" : "lazy"}
                      draggable={false}
                      className="relative h-full w-full select-none object-cover transition-transform duration-700 hover:scale-105"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="relative flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
            <ImageOff className="size-14 stroke-[1.2]" />
            <span className="text-sm">Photo coming soon</span>
          </div>
        )}

        <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-ink px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-foreground">{badge}</span>
        {soldOut && <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold uppercase text-white">Sold out</span>}

        {many && (
          <>
            <button
              type="button"
              aria-label="Previous picture"
              onClick={() => show(index - 1)}
              className="absolute left-3 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground opacity-0 shadow-lg backdrop-blur-sm transition-opacity hover:bg-ink focus-visible:opacity-100 group-hover:opacity-100 sm:flex"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next picture"
              onClick={() => show(index + 1)}
              className="absolute right-3 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink/70 text-ink-foreground opacity-0 shadow-lg backdrop-blur-sm transition-opacity hover:bg-ink focus-visible:opacity-100 group-hover:opacity-100 sm:flex"
            >
              <ChevronRight className="size-5" />
            </button>
            <span className="pointer-events-none absolute bottom-4 right-4 rounded-full bg-ink/75 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-foreground">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {many && (
        <div ref={thumbs} className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {images.map((src, thumb) => (
            <button
              key={src}
              type="button"
              aria-label={isVideo(src) ? `Show video ${thumb + 1}` : `Show picture ${thumb + 1}`}
              aria-current={thumb === index}
              onClick={() => show(thumb)}
              onMouseEnter={() => show(thumb, false)}
              className={cn(
                "relative size-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white transition-colors sm:size-20",
                thumb === index ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"
              )}
            >
              {isVideo(src) ? (
                <>
                  <video src={src} muted playsInline preload="metadata" tabIndex={-1} className="pointer-events-none h-full w-full bg-ink object-cover" />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex size-7 items-center justify-center rounded-full bg-ink/75 text-ink-foreground">
                      <Play className="ml-0.5 size-3.5 fill-current" />
                    </span>
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The gallery on a product page. With colours, only the picked colour's own
 * photos are shown (so colours never mix), followed by the product's videos;
 * a colour without photos of its own shows the product gallery.
 */
// Galeri yang menukar gambar mengikut warna yang dipilih.
export function ProductColorGallery({
  productId,
  colors,
  variants,
  images,
  ...rest
}: {
  productId: number;
  colors: ProductColor[];
  variants: { color?: string; stock: number }[];
  images: string[];
  name: string;
  badge: string;
  soldOut: boolean;
}) {
  // The picked colour, or (before anything is picked, also on the server) the default one.
  const picked = usePickedColor(productId) ?? defaultColor(colors, variants);
  const own = colors.find((color) => color.name === picked)?.images ?? [];
  const list = own.length ? [...own.map(apiUrl), ...images.filter(isVideo)] : images;
  return <ProductGallery key={own.length ? picked : "product"} images={list} {...rest} />;
}

const apiUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"}${path}`);
