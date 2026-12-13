"use client";
// GALERI REKA BENTUK awam (reka bentuk pelanggan yang diluluskan Office).

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, Shirt } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getDesignGallery, type GalleryDesign } from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";

/**
 * Home page: jerseys customers designed in the 3D designer and shared (approved
 * by Lakoh Sport). Shown as the 3D snapshots (front and back), so the page stays
 * light; hidden when there are none.
 */
export function DesignGallery() {
  const [designs, setDesigns] = useState<GalleryDesign[]>([]);
  const [open, setOpen] = useState<GalleryDesign | null>(null);
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    getDesignGallery(controller.signal)
      .then(setDesigns)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!designs.length) return null;

  const scroll = (direction: 1 | -1) => {
    const list = row.current;
    if (list) list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <section aria-labelledby="design-gallery" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Made in our 3D designer</p>
          <h2 id="design-gallery" className="text-display text-4xl font-extrabold sm:text-5xl">
            Designed by you.
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {designs.length > 3 && (
            <>
              <Button variant="outline" size="icon" aria-label="Previous designs" onClick={() => scroll(-1)}>
                <ChevronLeft className="size-4" />
              </Button>
              <Button variant="outline" size="icon" aria-label="More designs" onClick={() => scroll(1)}>
                <ChevronRight className="size-4" />
              </Button>
            </>
          )}
          <Link
            href="/jersey-designer"
            className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-ink hover:text-ink-foreground"
          >
            Design yours <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </div>

      <ul
        ref={row}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {designs.map((design) => {
          const preview = assetUrl(design.previewImageUrl);
          return (
            <li key={design.id} className="w-[85%] shrink-0 snap-start sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
              <button
                type="button"
                onClick={() => setOpen(design)}
                className="group block w-full overflow-hidden rounded-2xl border bg-card text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="relative block aspect-[2/1] overflow-hidden bg-gradient-to-b from-zinc-100 to-zinc-200">
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt={`${design.name}, front and back`}
                      loading="lazy"
                      className="size-full object-contain pt-4 transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <Shirt className="absolute inset-0 m-auto size-12 text-zinc-400" />
                  )}
                  {design.style && (
                    <span className="absolute left-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-medium text-ink-foreground">
                      {styleLabel(design.style)}
                    </span>
                  )}
                </span>
                <span className="block px-4 py-3">
                  <span className="block truncate font-semibold">{design.name}</span>
                  {design.designer && <span className="block text-xs text-muted-foreground">Designed by {design.designer}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="sm:max-w-3xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
                <DialogDescription>
                  {open.designer ? `Designed by ${open.designer}` : "Designed by a customer"}
                  {open.style ? ` · ${styleLabel(open.style)}` : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-xl bg-gradient-to-b from-zinc-100 to-zinc-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetUrl(open.previewImageUrl) ?? ""} alt={`${open.name}, front and back`} className="aspect-[2/1] w-full object-contain pt-4" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Like it? Make your own in the 3D designer: collar, colours, logos, names and numbers.</p>
                <Button variant="brand" nativeButton={false} render={<Link href="/jersey-designer" />}>
                  Start designing
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
