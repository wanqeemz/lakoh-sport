import { z } from "zod";
import { newPasswordSchema } from "../utils/password-policy";

export const registerCustomerSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters"),

  email: z
    .string()
    .email("Invalid email address"),

  password: newPasswordSchema,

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