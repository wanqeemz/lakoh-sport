import { z } from "zod";

export const PRODUCT_CATEGORIES = ["JERSEY", "PANTS", "SOCKS", "ACCESSORY"] as const;
// FREE = one size fits all (socks, accessories).
export const PRODUCT_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "FREE"] as const;

const productVariantSchema = z.object({
  size: z.enum(PRODUCT_SIZES),
  stock: z
    .number()
    .int()
    .min(0, "Stock cannot be negative"),
});

const productFields = {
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

  // Gallery in order (first = main picture). Only files uploaded to this shop.
  images: z
    .array(z.string().regex(/^\/uploads\/products\/[\w.-]+$/, "Invalid product image"))
    .max(8, "Up to 8 pictures per product")
    .refine((list) => new Set(list).size === list.length, "Each picture can only be added once")
    .optional(),

  // Jersey / pants only: this product's own size chart (cm). Null = the standard chart.
  sizeChart: z
    .object({
      rows: z
        .array(z.object({ size: z.enum(["XS", "S", "M", "L", "XL", "XXL"]), values: z.record(z.string().max(20), z.number().min(0).max(300).nullable()) }).strict())
        .max(6),
      note: z.string().trim().max(500),
    })
    .strict()
    .nullable()
    .optional(),

  // Show in the shop (false = hidden).
  isActive: z.boolean().optional(),

  variants: z
    .array(productVariantSchema)
    .min(1, "At least one product size is required")
    .refine((variants) => new Set(variants.map((variant) => variant.size)).size === variants.length, "Each size can only be added once"),
};

export const createProductSchema = z.object(productFields);

export const updateProductSchema = z.object(productFields);
