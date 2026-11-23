import { z } from "zod";

const productVariantSchema = z.object({
  size: z.enum([
    "XS",
    "S",
    "M",
    "L",
    "XL",
    "XXL",
  ]),

  stock: z
    .number({
      message: "Stock is required",
    })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be negative"),
});

export const productSchema = z.object({
  name: z
    .string()
    .min(3, "Product name must be at least 3 characters")
    .max(100, "Product name must not exceed 100 characters"),

  price: z
    .number({
      message: "Price is required",
    })
    .positive("Price must be greater than 0"),

  variants: z
    .array(productVariantSchema)
    .min(1, "At least one product size is required"),
});

export type ProductFormData = z.infer<typeof productSchema>;