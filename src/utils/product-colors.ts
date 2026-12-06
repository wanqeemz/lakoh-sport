// Fungsi bantuan untuk WARNA PRODUK (disimpan sebagai JSON dalam jadual products).
/** A product colour as stored in `products.colors`. */
export type ProductColor = { name: string; hex: string; images: string[] };

/** The colours of a product (from the JSON column); [] = no colours. */
export function productColors(value: unknown): ProductColor[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const color = item as Partial<ProductColor> | null;
    if (!color || typeof color.name !== "string" || !color.name) return [];
    return [
      {
        name: color.name,
        hex: typeof color.hex === "string" ? color.hex : "#CCCCCC",
        images: Array.isArray(color.images) ? color.images.filter((image): image is string => typeof image === "string") : [],
      },
    ];
  });
}

export const productColorNames = (value: unknown) => productColors(value).map((color) => color.name);

/** "Navy · M" style label for an order line (size only when there is no colour). */
export const colorSizeLabel = (color: string | null | undefined, size: string) => (color ? `${color} · ${size}` : size);
