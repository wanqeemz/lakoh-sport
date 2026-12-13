"use client";
// MEDAN WARNA PRODUK dalam borang: tambah warna, kod warna dan gambar setiap warna.

import { ChevronDown, ChevronUp, Palette, Plus, Trash2 } from "lucide-react";

import type { ProductColor } from "@/lib/types/product";
import { cn } from "@/lib/utils";
import { galleryProblem, ProductImagesField, type ProductImageItem } from "./product-images-field";

export const MAX_COLORS = 12;
export const MAX_COLOR_MEDIA = 6;
export const COLOR_NAME_MAX = 40;

/** A colour being edited: the name the office types, a swatch, its own photos and stock per size. */
export type ColorDraft = { key: string; name: string; hex: string; pictures: ProductImageItem[]; stock: Record<string, number> };

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Colours saved on a product, with each one's stock per size. */
// Tukar warna yang disimpan kepada format borang.
export function savedColors(product?: { colors?: ProductColor[] | null; variants?: { color?: string; size: string; stock: number }[] }): ColorDraft[] {
  return (product?.colors ?? []).map((color) => ({
    key: newKey(),
    name: color.name,
    hex: color.hex,
    pictures: color.images.map((url) => ({ key: url, url })),
    stock: Object.fromEntries((product?.variants ?? []).filter((variant) => variant.color === color.name).map((variant) => [variant.size, variant.stock])),
  }));
}

export const blankColor = (hex = "#173B72"): ColorDraft => ({ key: newKey(), name: "", hex, pictures: [], stock: {} });

/** First problem with the colours (names, photos), or null. */
// Semak kesilapan dalam senarai warna.
export function colorsProblem(colors: ColorDraft[]) {
  const names = new Set<string>();
  for (const [index, color] of colors.entries()) {
    const name = color.name.trim().replace(/\s+/g, " ");
    if (!name) return `Enter a name for color ${index + 1}.`;
    if (name.length > COLOR_NAME_MAX) return `"${name}" is too long (up to ${COLOR_NAME_MAX} characters).`;
    if (names.has(name.toLowerCase())) return `"${name}" is used twice. Give each color its own name.`;
    names.add(name.toLowerCase());
    const pictures = galleryProblem(color.pictures);
    if (pictures) return `${name}: ${pictures}`;
  }
  return null;
}

// A few swatches to start new colours with (the office can pick any).
const START_HEX = ["#173B72", "#C8102E", "#111111", "#FFFFFF", "#0B7A3B", "#F2C200"];

/**
 * Office › product form: the colours a product comes in. The office types each
 * colour's name (e.g. "Navy", "Merah Hitam"), picks a swatch and can add that
 * colour's own photos (shown when a customer picks it). Stock per colour and
 * size is entered under Sizes & Stock.
 */
// Komponen medan warna.
export function ProductColorsField({ colors, onChange }: { colors: ColorDraft[]; onChange: (colors: ColorDraft[]) => void }) {
  const update = (key: string, patch: Partial<ColorDraft>) => onChange(colors.map((color) => (color.key === key ? { ...color, ...patch } : color)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= colors.length) return;
    const next = [...colors];
    const [color] = next.splice(from, 1);
    next.splice(to, 0, color!);
    onChange(next);
  };
  const on = colors.length > 0;

  return (
    <div className="rounded-lg border p-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0"
          checked={on}
          onChange={(event) => onChange(event.target.checked ? [blankColor()] : [])}
        />
        <span>
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <Palette className="size-4" /> Comes in several colors
          </span>
          <span className="block text-xs text-muted-foreground">
            Customers pick a color, then a size. Each color has its own stock per size and, if you like, its own photos.
          </span>
        </span>
      </label>

      {on && (
        <div className="mt-3 space-y-3">
          {colors.map((color, index) => (
            <div key={color.key} className="space-y-3 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-end gap-2">
                <div>
                  <label className="text-xs font-medium" htmlFor={`color-hex-${color.key}`}>
                    Swatch
                  </label>
                  <input
                    id={`color-hex-${color.key}`}
                    type="color"
                    value={color.hex}
                    onChange={(event) => update(color.key, { hex: event.target.value.toUpperCase() })}
                    className="mt-1 block h-9 w-12 cursor-pointer rounded-md border bg-background p-1"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <label className="text-xs font-medium" htmlFor={`color-name-${color.key}`}>
                    Color name
                  </label>
                  <input
                    id={`color-name-${color.key}`}
                    value={color.name}
                    maxLength={COLOR_NAME_MAX}
                    onChange={(event) => update(color.key, { name: event.target.value })}
                    placeholder="e.g. Navy, Merah Hitam"
                    className={cn("mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm", !color.name.trim() && "border-amber-500")}
                  />
                </div>
                <div className="flex gap-1">
                  <button type="button" aria-label={`Move ${color.name || `color ${index + 1}`} up`} disabled={index === 0} onClick={() => move(index, index - 1)} className="flex size-9 items-center justify-center rounded-md border bg-background hover:bg-muted disabled:opacity-30">
                    <ChevronUp className="size-4" />
                  </button>
                  <button type="button" aria-label={`Move ${color.name || `color ${index + 1}`} down`} disabled={index === colors.length - 1} onClick={() => move(index, index + 1)} className="flex size-9 items-center justify-center rounded-md border bg-background hover:bg-muted disabled:opacity-30">
                    <ChevronDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${color.name || `color ${index + 1}`}`}
                    onClick={() => onChange(colors.filter((other) => other.key !== color.key))}
                    className="flex size-9 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <ProductImagesField
                compact
                items={color.pictures}
                onChange={(pictures) => update(color.key, { pictures })}
                max={MAX_COLOR_MEDIA}
                title={`${color.name.trim() || "This color"}: photos & videos`}
                hint="Shown on their own when a customer picks this color (the product videos follow), so add every angle of this color here. With none, the product photos are shown. The first must be a photo."
              />
            </div>
          ))}
          {colors.length < MAX_COLORS && (
            <button
              type="button"
              onClick={() => onChange([...colors, blankColor(START_HEX[colors.length % START_HEX.length])])}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-sm font-medium hover:bg-muted"
            >
              <Plus className="size-4" /> Add color
            </button>
          )}
          <p className="text-xs text-muted-foreground">The first color is shown first on the product page. Up to {MAX_COLORS} colors.</p>
        </div>
      )}
    </div>
  );
}
