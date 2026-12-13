"use client";
// MEDAN GAMBAR PRODUK: muat naik, susun semula dan buang gambar/video galeri.

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Play, Star, X } from "lucide-react";

import { isVideo, isVideoFile, MEDIA_ACCEPT, mediaFileProblem } from "@/lib/media";
import { cn } from "@/lib/utils";

export const MAX_PRODUCT_MEDIA = 10;
export const MAX_PRODUCT_VIDEOS = 2;

/** A photo / video already saved (url) or just chosen (file, uploaded when the product is saved). */
export type ProductImageItem = { key: string; url: string; file?: File };

const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000").replace(/\/$/, "");
const previewUrl = (item: ProductImageItem) => (item.file ? item.url : /^(https?:|blob:)/.test(item.url) ? item.url : `${apiBase}${item.url}`);
export const itemIsVideo = (item: ProductImageItem) => (item.file ? isVideoFile(item.file) : isVideo(item.url));

/** Photos and videos saved on a product, as editable items. */
export function savedImages(product?: { image: string | null; images?: string[] | null }): ProductImageItem[] {
  const list = product?.images?.length ? product.images : product?.image ? [product.image] : [];
  return list.map((url) => ({ key: url, url }));
}

/** The first item is the main picture, so it must be a photo. Returns an error or null. */
// Semak kesilapan galeri (contoh: terlalu banyak video).
export function galleryProblem(items: ProductImageItem[]) {
  if (items.length && itemIsVideo(items[0]!)) return "The first item is the main picture: move a photo to the front.";
  return null;
}

/**
 * Office › Add / Edit product: the gallery of photos and videos. The first
 * photo is the main picture (shop lists, cart, orders); the arrows change the
 * order, the star makes a photo the main one. New files upload when the
 * product is saved.
 */
// Komponen medan gambar.
export function ProductImagesField({
  items,
  onChange,
  max = MAX_PRODUCT_MEDIA,
  title = "Product photos & videos",
  hint,
  compact = false,
}: {
  items: ProductImageItem[];
  onChange: (items: ProductImageItem[]) => void;
  /** Most photos and videos allowed (a colour has fewer). */
  max?: number;
  title?: string;
  /** Replaces the help text under the title. */
  hint?: string;
  /** Smaller tiles (colour photos). */
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  // Free the previews of chosen files when they leave.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const live = new Set(items.filter((item) => item.file).map((item) => item.url));
    for (const url of previews.current) if (!live.has(url)) URL.revokeObjectURL(url);
    previews.current = live;
  }, [items]);

  const videos = items.filter(itemIsVideo).length;

  // Tambah fail yang dipilih.
  function add(files: FileList | null) {
    if (!files?.length) return;
    const problems: string[] = [];
    const next = [...items];
    let videoCount = videos;
    for (const file of files) {
      if (next.length >= max) {
        problems.push(`Up to ${max} photos and videos here.`);
        break;
      }
      const problem = mediaFileProblem(file);
      if (problem) {
        problems.push(problem);
        continue;
      }
      const video = isVideoFile(file);
      if (video && videoCount >= MAX_PRODUCT_VIDEOS) {
        problems.push(`Up to ${MAX_PRODUCT_VIDEOS} videos per product.`);
        continue;
      }
      if (video) videoCount++;
      const item = { key: `${file.name}-${file.size}-${Math.random()}`, url: URL.createObjectURL(file), file };
      // A photo added to a gallery that starts with a video becomes the main picture.
      if (!video && next.length && itemIsVideo(next[0]!) && !next.some((other) => !itemIsVideo(other))) next.unshift(item);
      else next.push(item);
    }
    setNotice([...new Set(problems)].join(" "));
    onChange(next);
  }

  // Tukar susunan gambar.
  function move(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  }

  const problem = galleryProblem(items);

  return (
    <div>
      <p className="text-sm font-medium">
        {title}{" "}
        <span className="font-normal text-muted-foreground">
          ({items.length}/{max}
          {videos > 0 && `, ${videos} video${videos > 1 ? "s" : ""}`})
        </span>
      </p>
      <p className="text-xs text-muted-foreground">
        {hint ?? <>The shop shows only the main picture; customers see every photo and video when they open the product. The first item must be a photo. JPG, PNG or WebP up to 10 MB; MP4, MOV or WebM up to 50 MB ({MAX_PRODUCT_VIDEOS} videos max).</>}
      </p>
      <div className={cn("mt-2 grid gap-2", compact ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-4")}>
        {items.map((item, index) => {
          const video = itemIsVideo(item);
          const label = video ? `video ${index + 1}` : `picture ${index + 1}`;
          return (
            <div key={item.key} className={cn("group relative aspect-square overflow-hidden rounded-lg border bg-white", index === 0 && !video && "ring-2 ring-brand", index === 0 && video && "ring-2 ring-destructive")}>
              {video ? (
                <>
                  <video src={previewUrl(item)} muted playsInline preload="metadata" className="h-full w-full bg-ink object-cover" />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex size-9 items-center justify-center rounded-full bg-ink/70 text-ink-foreground">
                      <Play className="ml-0.5 size-4 fill-current" />
                    </span>
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl(item)} alt={`Picture ${index + 1}`} className="h-full w-full object-contain p-1" />
              )}
              {index === 0 && !video && <span className="absolute left-1 top-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-brand-foreground">Main</span>}
              {video && <span className="absolute left-1 top-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-bold text-ink-foreground">Video</span>}
              {item.file && <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold text-ink-foreground">New</span>}
              <button
                type="button"
                aria-label={`Remove ${label}`}
                onClick={() => onChange(items.filter((other) => other.key !== item.key))}
                className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-red-600"
              >
                <X className="size-3.5" />
              </button>
              <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                {index > 0 && !video && (
                  <button type="button" aria-label={`Make picture ${index + 1} the main picture`} title="Make main picture" onClick={() => move(index, 0)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-brand hover:bg-ink">
                    <Star className="size-3.5" />
                  </button>
                )}
                <button type="button" aria-label={`Move ${label} left`} disabled={index === 0 || (video && index === 1)} onClick={() => move(index, index - 1)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-ink disabled:opacity-30">
                  <ChevronLeft className="size-3.5" />
                </button>
                <button type="button" aria-label={`Move ${label} right`} disabled={index === items.length - 1 || (index === 0 && itemIsVideo(items[1]!))} onClick={() => move(index, index + 1)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-ink disabled:opacity-30">
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })}
        {items.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-2 text-center text-xs font-medium text-muted-foreground transition-colors hover:border-brand hover:text-foreground"
          >
            <ImagePlus className="size-6" />
            {compact ? "Add" : "Add photos / videos"}
          </button>
        )}
      </div>
      {(problem || notice) && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {problem ?? notice}
        </p>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept={MEDIA_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Add product photos and videos"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
