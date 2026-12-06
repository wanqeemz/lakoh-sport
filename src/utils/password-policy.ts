// Peraturan KATA LALUAN baru (panjang, huruf besar/kecil, nombor ...) untuk pelanggan dan admin.
import { z } from "zod";

/**
 * Rules for any new password (register, change, reset) for customers and admins.
 * Login is not checked against these, so older passwords still sign in.
 * Keep in step with lib/password-policy.ts in the frontend.
 */
// Senarai peraturan; setiap satu ada ujian dan mesej ralat.
export const PASSWORD_RULES: { test: (value: string) => boolean; message: string }[] = [
  { test: (value) => value.length >= 8, message: "Password must be at least 8 characters" },
  { test: (value) => /[A-Z]/.test(value), message: "Password must include an uppercase letter (A-Z)" },
  { test: (value) => /[a-z]/.test(value), message: "Password must include a lowercase letter (a-z)" },
  { test: (value) => /[0-9]/.test(value), message: "Password must include a number (0-9)" },
  { test: (value) => /[^A-Za-z0-9\s]/.test(value), message: "Password must include a symbol (e.g. ! @ # $ %)" },
  { test: (value) => !/\s/.test(value), message: "Password must not contain spaces" },
  // bcrypt only uses the first 72 bytes, so longer passwords would be silently cut.
  { test: (value) => Buffer.byteLength(value, "utf8") <= 72, message: "Password must not exceed 72 characters" },
];

// Schema Zod yang menyemak kata laluan mengikut semua peraturan di atas.
export const newPasswordSchema = z.string().superRefine((value, ctx) => {
  const failed = PASSWORD_RULES.find((rule) => !rule.test(value));
  if (failed) ctx.addIssue({ code: "custom", message: failed.message });
});
