"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Star, X } from "lucide-react";

import { cn } from "@/lib/utils";

export const MAX_PRODUCT_IMAGES = 8;

/** A picture already saved (url) or just chosen (file, uploaded when the product is saved). */
export type ProductImageItem = { key: string; url: string; file?: File };

const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000").replace(/\/$/, "");
const previewUrl = (item: ProductImageItem) => (item.file ? item.url : /^(https?:|blob:)/.test(item.url) ? item.url : `${apiBase}${item.url}`);

/** Pictures saved on a product, as editable items. */
export function savedImages(product?: { image: string | null; images?: string[] | null }): ProductImageItem[] {
  const list = product?.images?.length ? product.images : product?.image ? [product.image] : [];
  return list.map((url) => ({ key: url, url }));
}

/**
 * Office › Add / Edit product: the gallery. The first picture is the main one
 * (shop lists, cart, orders); the arrows change the order, the star makes a
 * picture the main one. New pictures upload when the product is saved.
 */
export function ProductImagesField({ items, onChange }: { items: ProductImageItem[]; onChange: (items: ProductImageItem[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Free the previews of chosen files when they leave.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const live = new Set(items.filter((item) => item.file).map((item) => item.url));
    for (const url of previews.current) if (!live.has(url)) URL.revokeObjectURL(url);
    previews.current = live;
  }, [items]);

  function add(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PRODUCT_IMAGES - items.length;
    const chosen = [...files].filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type)).slice(0, room);
    onChange([...items, ...chosen.map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, url: URL.createObjectURL(file), file }))]);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  }

  return (
    <div>
      <p className="text-sm font-medium">
        Product pictures <span className="font-normal text-muted-foreground">({items.length}/{MAX_PRODUCT_IMAGES})</span>
      </p>
      <p className="text-xs text-muted-foreground">Customers swipe through them on the product page. The first one is the main picture; JPG, PNG or WebP up to 5 MB each.</p>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map((item, index) => (
          <div key={item.key} className={cn("group relative aspect-square overflow-hidden rounded-lg border bg-white", index === 0 && "ring-2 ring-brand")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl(item)} alt={`Picture ${index + 1}`} className="h-full w-full object-contain p-1" />
            {index === 0 && <span className="absolute left-1 top-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-brand-foreground">Main</span>}
            {item.file && <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold text-ink-foreground">New</span>}
            <button
              type="button"
              aria-label={`Remove picture ${index + 1}`}
              onClick={() => onChange(items.filter((other) => other.key !== item.key))}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-red-600"
            >
              <X className="size-3.5" />
            </button>
            <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
              {index > 0 && (
                <button type="button" aria-label={`Make picture ${index + 1} the main picture`} title="Make main picture" onClick={() => move(index, 0)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-brand hover:bg-ink">
                  <Star className="size-3.5" />
                </button>
              )}
              <button type="button" aria-label={`Move picture ${index + 1} left`} disabled={index === 0} onClick={() => move(index, index - 1)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-ink disabled:opacity-30">
                <ChevronLeft className="size-3.5" />
              </button>
              <button type="button" aria-label={`Move picture ${index + 1} right`} disabled={index === items.length - 1} onClick={() => move(index, index + 1)} className="flex size-6 items-center justify-center rounded-full bg-ink/80 text-ink-foreground hover:bg-ink disabled:opacity-30">
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        ))}
        {items.length < MAX_PRODUCT_IMAGES && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs font-medium text-muted-foreground transition-colors hover:border-brand hover:text-foreground"
          >
            <ImagePlus className="size-6" />
            Add pictures
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Add product pictures"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
