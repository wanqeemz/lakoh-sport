// Schema Zod untuk PRODUK: nama, harga, kategori, gambar, warna dan stok ikut saiz.
import { z } from "zod";
import { isVideoUrl } from "../utils/media-files";
import { SIZE_CODE } from "../utils/sizes";

export const PRODUCT_MEDIA_MAX = 10;
export const PRODUCT_VIDEO_MAX = 2;

export const PRODUCT_CATEGORIES = ["JERSEY", "PANTS", "SOCKS", "ACCESSORY"] as const;
// Sizes: built-in adult / kids ones plus any the office added (utils/sizes.ts).
// The routes check that each size is in that list; here only the format.
export const sizeCodeSchema = z.string().trim().toUpperCase().regex(SIZE_CODE, "Invalid size");

export const PRODUCT_COLOR_MAX = 12;
export const PRODUCT_COLOR_MEDIA_MAX = 6;

// A colour name typed by the office ("Navy", "Merah Hitam" …); "" = no colour.
export const colorNameSchema = z
  .string()
  .trim()
  .max(40, "Color name must not exceed 40 characters")
  .transform((value) => value.replace(/\s+/g, " "));

const mediaUrl = z.string().regex(/^\/uploads\/products\/[\w.-]+$/, "Invalid product photo or video");

// Satu warna produk: nama, kod warna dan gambar.
const productColorSchema = z
  .object({
    name: colorNameSchema.refine((value) => value.length > 0, "Enter the color name"),
    // Swatch shown on the color button.
    hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid color").transform((value) => value.toUpperCase()),
    // This colour's own photos (empty = use the product gallery).
    images: z
      .array(mediaUrl)
      .max(PRODUCT_COLOR_MEDIA_MAX, `Up to ${PRODUCT_COLOR_MEDIA_MAX} photos and videos per color`)
      .refine((list) => new Set(list).size === list.length, "Each photo or video can only be added once")
      .refine((list) => list.filter(isVideoUrl).length <= PRODUCT_VIDEO_MAX, `Up to ${PRODUCT_VIDEO_MAX} videos per color`)
      .refine((list) => !list.length || !isVideoUrl(list[0]!), "A color's first item must be a photo")
      .default([]),
  })
  .strict();

// Satu varian stok: warna + saiz + bilangan stok.
const productVariantSchema = z.object({
  color: colorNameSchema.default(""),
  size: sizeCodeSchema,
  stock: z
    .number()
    .int()
    .min(0, "Stock cannot be negative"),
  // The stock shown when the edit form was opened, so sales made while editing aren't overwritten.
  // Stok semasa borang ubah dibuka: jualan yang berlaku ketika borang terbuka tidak hilang.
  seenStock: z.number().int().optional(),
});

// Semua medan produk yang dihantar dari borang Office.
const productFields = {
  // The store's own code (Lakoh Sport calls it the jersey code, e.g. "PC 01"); empty = none.
  code: z
    .string()
    .trim()
    .max(40, "Product code must not exceed 40 characters")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$|^$/, "Use letters, numbers, spaces and - _ . / only")
    .transform((value) => value.replace(/\s+/g, " ").toUpperCase() || null)
    .nullable()
    .optional(),

  name: z
    .string()
    .trim()
    .min(3, "Product name must be at least 3 characters")
    .max(100, "Product name must not exceed 100 characters"),

  category: z.enum(PRODUCT_CATEGORIES).default("JERSEY"),

  description: z
    .string()
    .trim()
    .max(2000, "Description must not exceed 2000 characters")
    .optional()
    .nullable()
    .transform((value) => value || null),

  price: z
    .number()
    .positive("Price must be greater than 0"),

  image: z
    .string()
    .optional(),

  // Gallery in order: photos and videos (first = main picture, always a photo).
  // Only files uploaded to this shop.
  images: z
    .array(mediaUrl)
    .max(PRODUCT_MEDIA_MAX, `Up to ${PRODUCT_MEDIA_MAX} photos and videos per product`)
    .refine((list) => new Set(list).size === list.length, "Each photo or video can only be added once")
    .refine((list) => list.filter(isVideoUrl).length <= PRODUCT_VIDEO_MAX, `Up to ${PRODUCT_VIDEO_MAX} videos per product`)
    .refine((list) => !list.length || !isVideoUrl(list[0]!), "The first item is the main picture: it must be a photo, not a video")
    .optional(),

  // Jersey / pants only: this product's own size chart (cm). Null = the standard chart.
  sizeChart: z
    .object({
      rows: z
        .array(z.object({ size: sizeCodeSchema, values: z.record(z.string().max(20), z.number().min(0).max(300).nullable()) }).strict())
        .max(40),
      note: z.string().trim().max(500),
    })
    .strict()
    .nullable()
    .optional(),

  // Show in the shop (false = hidden).
  isActive: z.boolean().optional(),

  // Colours (optional). With colours, every variant names one of them.
  colors: z
    .array(productColorSchema)
    .max(PRODUCT_COLOR_MAX, `Up to ${PRODUCT_COLOR_MAX} colors per product`)
    .refine((list) => new Set(list.map((color) => color.name.toLowerCase())).size === list.length, "Each color name can only be used once")
    .optional(),

  variants: z
    .array(productVariantSchema)
    .min(1, "At least one product size is required")
    .refine(
      (variants) => new Set(variants.map((variant) => `${variant.color.toLowerCase()}|${variant.size}`)).size === variants.length,
      "Each size can only be added once (per color)"
    ),
};

// Pastikan stok sepadan dengan senarai warna.
/** Variants must match the colours: none without colours, a known colour with them, every colour stocked. */
function checkColors(data: { colors?: { name: string }[] | undefined; variants: { color: string }[] }, ctx: z.RefinementCtx) {
  const colors = data.colors ?? [];
  if (!colors.length) {
    if (data.variants.some((variant) => variant.color)) ctx.addIssue({ code: "custom", path: ["variants"], message: "Add the color first, or remove the color from the sizes" });
    return;
  }
  const byName = new Map(colors.map((color) => [color.name.toLowerCase(), color.name]));
  for (const variant of data.variants) {
    const name = byName.get(variant.color.toLowerCase());
    if (!name) {
      ctx.addIssue({ code: "custom", path: ["variants"], message: variant.color ? `Unknown color "${variant.color}"` : "Choose a color for every size" });
      return;
    }
    variant.color = name; // same spelling as the colour list
  }
  for (const color of colors) {
    if (!data.variants.some((variant) => variant.color === color.name)) {
      ctx.addIssue({ code: "custom", path: ["variants"], message: `Tick at least one size for ${color.name}` });
      return;
    }
  }
}

// Schema untuk tambah produk dan kemas kini produk.
export const createProductSchema = z.object(productFields).superRefine(checkColors);

export const updateProductSchema = z.object(productFields).superRefine(checkColors);
