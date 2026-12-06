"use client";
// Ingat WARNA PRODUK yang dipilih supaya galeri dan butang beli memaparkan warna yang sama.

import { useEffect } from "react";
import { create } from "zustand";

import type { ProductColor } from "@/lib/types/product";

/**
 * The colour picked on a product page, shared by the gallery (shows that
 * colour's photos), the size buttons and the team order.
 */
type ColorState = { productId: number | null; color: string | null; pick: (productId: number, color: string | null) => void };

const useColorStore = create<ColorState>()((set) => ({
  productId: null,
  color: null,
  pick: (productId, color) => set({ productId, color }),
}));

/** First colour with stock (else the first colour); null when the product has no colours. */
export function defaultColor(colors: ProductColor[], variants: { color?: string; stock: number }[]) {
  if (!colors.length) return null;
  return (colors.find((color) => variants.some((variant) => variant.color === color.name && variant.stock > 0)) ?? colors[0]).name;
}

/** [selected colour, pick] for this product; starts on `defaultColor`. */
export function useProductColor(productId: number, colors: ProductColor[], variants: { color?: string; stock: number }[]) {
  const current = usePickedColor(productId);
  const pick = useColorStore((state) => state.pick);
  const fallback = defaultColor(colors, variants);
  const known = colors.some((color) => color.name === current);
  const selected = known ? current : fallback;

  // Remember the default so every part of the page agrees.
  useEffect(() => {
    if (!known && fallback) pick(productId, fallback);
  }, [known, fallback, productId, pick]);

  return [selected, (color: string) => pick(productId, color)] as const;
}

/** Read-only: the colour picked for this product (null = none picked / no colours). */
export function usePickedColor(productId: number) {
  return useColorStore((state) => (state.productId === productId ? state.color : null));
}
