// Schema Zod untuk data admin (daftar dan log masuk).
import { z } from "zod";
import { newPasswordSchema } from "../utils/password-policy";

// Data yang wajib semasa mendaftar admin baru.
export const registerAdminSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters"),

  email: z
    .string()
    .email("Invalid email address"),

  role: z.enum(["ADMIN", "SALES_ADMIN"]).default("SALES_ADMIN"),
  
  password: newPasswordSchema,
});

// Data log masuk admin: email dan kata laluan.
export const loginAdminSchema = z.object({
  email: z
    .string()
    .email("Invalid email address"),

  password: z
    .string()
    .min(1, "Password is required"),
});