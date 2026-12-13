// Semak KATA LALUAN baru di borang (peraturan sama seperti backend).
/**
 * Rules for a new password (register, change, reset). The backend checks the
 * same list in src/utils/password-policy.ts; keep the two in step.
 */
export const PASSWORD_RULES: { label: string; message: string; test: (value: string) => boolean }[] = [
  { label: "At least 8 characters", message: "Password must be at least 8 characters", test: (value) => value.length >= 8 },
  { label: "One uppercase letter (A-Z)", message: "Password must include an uppercase letter (A-Z)", test: (value) => /[A-Z]/.test(value) },
  { label: "One lowercase letter (a-z)", message: "Password must include a lowercase letter (a-z)", test: (value) => /[a-z]/.test(value) },
  { label: "One number (0-9)", message: "Password must include a number (0-9)", test: (value) => /[0-9]/.test(value) },
  { label: "One symbol (e.g. ! @ # $ %)", message: "Password must include a symbol (e.g. ! @ # $ %)", test: (value) => /[^A-Za-z0-9\s]/.test(value) },
  { label: "No spaces", message: "Password must not contain spaces", test: (value) => !/\s/.test(value) },
];

const MAX_BYTES = 72; // bcrypt only uses the first 72 bytes.

/** First rule the password breaks, or "" when it is acceptable. */
export function passwordProblem(value: string): string {
  const failed = PASSWORD_RULES.find((rule) => !rule.test(value));
  if (failed) return failed.message;
  if (new TextEncoder().encode(value).length > MAX_BYTES) return "Password must not exceed 72 characters";
  return "";
}
