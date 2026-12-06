// Semakan sebelum sistem dilancarkan (go-live): beri amaran jika tetapan .env masih nilai ujian.
/**
 * At start-up, list settings in .env that are still test or placeholder values
 * (names only; values are never printed). In production each one is a warning.
 * The full checklist is in the frontend repo: docs/go-live.md.
 */
export function goLiveCheck(env: NodeJS.ProcessEnv = process.env) {
  const todo: string[] = [];
  const has = (name: string) => Boolean(env[name]?.trim());

  if (!has("JWT_SECRET") || (env.JWT_SECRET ?? "").length < 32) todo.push("JWT_SECRET: use a long random secret (32+ characters)");
  if (!has("FRONTEND_URL") || /localhost|127\.0\.0\.1|trycloudflare/.test(env.FRONTEND_URL ?? "")) todo.push("FRONTEND_URL: set the live store address (https://…)");
  if (!has("BACKEND_PUBLIC_URL") || /localhost|127\.0\.0\.1|trycloudflare/.test(env.BACKEND_PUBLIC_URL ?? "")) todo.push("BACKEND_PUBLIC_URL: set the live API address (https://…)");
  if (!has("STRIPE_SECRET_KEY")) todo.push("STRIPE_SECRET_KEY: missing (online payments are off)");
  else if (env.STRIPE_SECRET_KEY!.startsWith("sk_test_")) todo.push("STRIPE_SECRET_KEY: still a test key (sk_test_…); use the live key (sk_live_…)");
  if (!has("STRIPE_WEBHOOK_SECRET")) todo.push("STRIPE_WEBHOOK_SECRET: missing (add the live webhook endpoint in the Stripe dashboard)");
  if (!has("VAPID_PUBLIC_KEY") || !has("VAPID_PRIVATE_KEY")) todo.push("VAPID keys: missing (phone notifications are off)");
  if (!has("VAPID_SUBJECT") || /example\.com/.test(env.VAPID_SUBJECT ?? "")) todo.push("VAPID_SUBJECT: use the shop's real email, e.g. mailto:hello@yourshop.com");
  if (!has("SMTP_HOST") || !has("SMTP_USER")) todo.push("SMTP_*: email isn't set up (no order or reminder emails)");
  if (!has("GOOGLE_CLIENT_ID")) todo.push("GOOGLE_CLIENT_ID: not set (the Google sign-in button stays hidden)");
  if (!has("FACEBOOK_APP_ID") || !has("FACEBOOK_APP_SECRET")) todo.push("FACEBOOK_APP_ID / FACEBOOK_APP_SECRET: not set (the Facebook sign-in button stays hidden)");

  if (!todo.length) return;
  const production = env.NODE_ENV === "production";
  const header = production ? "⚠ Go-live check: these settings still need attention" : "Go-live checklist (fine for local testing)";
  (production ? console.warn : console.log)(`${header}:\n  - ${todo.join("\n  - ")}`);
}
