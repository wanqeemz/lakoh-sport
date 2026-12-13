"use client";
// PEMILIH WARNA produk.

import { Check } from "lucide-react";

import { isVideo } from "@/lib/media";
import type { ProductColor } from "@/lib/types/product";
import { cn } from "@/lib/utils";

/** Colour buttons (swatch + name typed by the office). Colours without any stock are crossed out. */
export function ColorPicker({
  colors,
  selected,
  onSelect,
  stockOf,
  className,
}: {
  colors: ProductColor[];
  selected: string | null;
  onSelect: (color: string) => void;
  stockOf: (color: string) => number;
  className?: string;
}) {
  if (!colors.length) return null;
  return (
    <div className={className}>
      <p className="mb-3 text-sm font-semibold uppercase tracking-wider">
        Color{selected && <span className="ml-2 font-normal normal-case tracking-normal text-muted-foreground">{selected}</span>}
      </p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
        {colors.map((color) => {
          const isSelected = color.name === selected;
          const out = stockOf(color.name) <= 0;
          return (
            <button
              key={color.name}
              type="button"
              role="radio"
              aria-checked={isSelected}
              title={out ? `${color.name}: sold out` : color.name}
              onClick={() => onSelect(color.name)}
              className={cn(
                "relative flex h-12 items-center gap-2 rounded-xl border-2 bg-card py-1 pl-1.5 pr-3.5 text-sm font-semibold transition-all",
                isSelected ? "border-ink shadow-md shadow-ink/20" : "border-border hover:-translate-y-0.5 hover:border-ink",
                out && "border-dashed text-muted-foreground/70"
              )}
            >
              <ColorSwatch color={color} className={cn("size-8", out && "opacity-50")} />
              <span className={cn(out && "line-through")}>{color.name}</span>
              {isSelected && (
                <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground ring-2 ring-background">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The colour as a round dot: its first photo when it has one, else the swatch colour. */
export function ColorSwatch({ color, className, photo = false }: { color: Pick<ProductColor, "hex" | "images">; className?: string; photo?: boolean }) {
  const image = photo ? color.images.find((url) => !isVideo(url)) : undefined;
  return (
    <span
      aria-hidden
      className={cn("block shrink-0 overflow-hidden rounded-full border border-black/10 bg-cover bg-center", className)}
      style={{ backgroundColor: color.hex, ...(image ? { backgroundImage: `url(${imageUrl(image)})` } : {}) }}
    />
  );
}

const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"}${path}`);
