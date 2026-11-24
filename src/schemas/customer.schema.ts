import { z } from "zod";

export const registerCustomerSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters"),

  email: z
    .string()
    .email("Invalid email address"),

  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    // bcrypt only uses the first 72 bytes, so longer passwords would be silently cut.
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 characters"),

  phone: z
    .string()
    .max(20, "Phone number must not exceed 20 characters")
    .optional(),
});

export const loginCustomerSchema = z.object({
  email: z
    .string()
    .email("Invalid email address"),

  password: z
    .string()
    .min(1, "Password is required"),
});