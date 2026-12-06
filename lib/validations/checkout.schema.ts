// Schema Zod untuk borang CHECKOUT (nama, telefon, alamat penghantaran).
import { z } from "zod";

export const checkoutSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Recipient name is required")
    .max(100, "Name must not exceed 100 characters"),

  // The courier calls this number. Malaysian numbers: 9 to 13 digits.
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 -]*$/, "Use digits only, e.g. 012-345 6789")
    .refine((value) => {
      const digits = value.replace(/\D/g, "").length;
      return digits >= 9 && digits <= 13;
    }, "Enter a valid phone number, e.g. 012-345 6789"),

  address: z
    .string()
    .trim()
    .min(5, "Address must be at least 5 characters")
    .max(255, "Address must not exceed 255 characters"),

  postcode: z
    .string()
    .regex(/^\d{5}$/, "Postcode must be 5 digits"),

  city: z
    .string()
    .trim()
    .min(2, "City is required")
    .max(100, "City must not exceed 100 characters"),

  state: z
    .string()
    .min(2, "Choose your state")
    .max(100, "State must not exceed 100 characters"),

  notes: z.string().trim().max(500, "Notes must not exceed 500 characters"),
});

export type CheckoutFormData = z.infer<typeof checkoutSchema>;
