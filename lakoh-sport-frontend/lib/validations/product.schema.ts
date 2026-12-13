// Schema Zod untuk borang PRODUK di Office.
import { z } from "zod";

import { PRODUCT_CATEGORIES } from "@/lib/api/products";

const productVariantSchema = z.object({
  size: z.string().min(1),

  // Only sizes that are ticked are sent.
  offered: z.boolean(),

  stock: z
    .number({
      message: "Stock is required",
    })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be negative"),
});

export const productSchema = z.object({
  code: z
    .string()
    .trim()
    .max(40, "Product code must not exceed 40 characters")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$|^$/, "Use letters, numbers, spaces and - _ . / only"),

  name: z
    .string()
    .trim()
    .min(3, "Product name must be at least 3 characters")
    .max(100, "Product name must not exceed 100 characters"),

  category: z.enum(PRODUCT_CATEGORIES),

  description: z.string().trim().max(2000, "Description must not exceed 2000 characters"),

  price: z
    .number({
      message: "Price is required",
    })
    .positive("Price must be greater than 0"),

  variants: z
    .array(productVariantSchema)
    .refine((variants) => variants.some((variant) => variant.offered), "Tick at least one size"),
});

export type ProductFormData = z.infer<typeof productSchema>;
