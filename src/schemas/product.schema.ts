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
    .number()
    .int()
    .min(0, "Stock cannot be negative"),
});

export const createProductSchema = z.object({
  name: z
    .string()
    .min(3, "Product name must be at least 3 characters")
    .max(100, "Product name must not exceed 100 characters"),

  price: z
    .number()
    .positive("Price must be greater than 0"),

  image: z
    .string()
    .optional(),

  variants: z
    .array(productVariantSchema)
    .min(1, "At least one product size is required"),
});

export const updateProductSchema = z.object({
  name: z
    .string()
    .min(3, "Product name must be at least 3 characters")
    .max(100, "Product name must not exceed 100 characters"),

  price: z
    .number()
    .positive("Price must be greater than 0"),

  image: z
    .string()
    .optional(),

  variants: z
    .array(productVariantSchema)
    .min(1, "At least one product size is required"),
});