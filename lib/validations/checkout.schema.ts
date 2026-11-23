import { z } from "zod";

export const checkoutSchema = z.object({
  address: z
    .string()
    .min(5, "Address must be at least 5 characters")
    .max(255, "Address must not exceed 255 characters"),

  postcode: z
    .string()
    .regex(/^\d{5}$/, "Postcode must be 5 digits"),

  city: z
    .string()
    .min(2, "City is required")
    .max(100, "City must not exceed 100 characters"),

  state: z
    .string()
    .min(2, "State is required")
    .max(100, "State must not exceed 100 characters"),
});

export type CheckoutFormData = z.infer<
  typeof checkoutSchema
>;