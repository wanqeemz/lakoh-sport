// PEMBAYARAN STRIPE: cipta halaman bayaran (Stripe Checkout), semak status bayaran,
// tutup pautan lama dan sahkan webhook. Status 'dibayar' hanya diambil dari Stripe.
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stripe Checkout (hosted payment page) for shop / custom jersey orders and
 * pitch bookings. Calls the Stripe REST API directly.
 *
 *   STRIPE_SECRET_KEY        sk_test_… (test mode) or sk_live_…
 *   STRIPE_WEBHOOK_SECRET    whsec_… (optional locally: returning customers are
 *                            verified with the API; needed once live)
 *   STRIPE_PAYMENT_METHODS   default "card,grabpay": card plus a QR wallet.
 *                            Each one must be turned on in Dashboard ›
 *                            Settings › Payment methods (also alipay, fpx…).
 *   FRONTEND_URL             where customers come back after paying.
 *
 * The paid state is only ever taken from Stripe itself (webhook with a valid
 * signature, or a session fetched with the secret key), never from the browser.
 */

export class StripeConfigurationError extends Error {}
export class StripeRequestError extends Error {
  constructor(message: string, public status: number, public param?: string, public code?: string) {
    super(message);
  }
}

const STRIPE_API = "https://api.stripe.com";
export const STRIPE_CHECKOUT_ORIGIN = "https://checkout.stripe.com";
const KNOWN_METHODS = new Set(["card", "grabpay", "alipay", "wechat_pay", "fpx", "paynow", "promptpay", "link"]);

/** Labels for the payment methods customers see in the shop. */
export const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  grabpay: "GrabPay (QR)",
  alipay: "Alipay (QR)",
  wechat_pay: "WeChat Pay (QR)",
  fpx: "FPX online banking",
  paynow: "PayNow (QR)",
  promptpay: "PromptPay (QR)",
  link: "Link",
};

// URL frontend untuk pelanggan kembali selepas membayar.
function frontendUrl() {
  const raw = process.env.FRONTEND_URL?.trim();
  try {
    const url = new URL(raw || "");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
    return url.href.replace(/\/$/, "");
  } catch {
    throw new StripeConfigurationError("Payment setup is incomplete: set FRONTEND_URL to your website address.");
  }
}

function apiBase() {
  // Only for local tests against a fake Stripe server.
  const raw = process.env.STRIPE_API_BASE?.trim();
  if (!raw) return STRIPE_API;
  const url = new URL(raw);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new StripeConfigurationError("STRIPE_API_BASE may only point to a local test server.");
  return url.href.replace(/\/$/, "");
}

// Kaedah bayaran yang dibenarkan (kad, GrabPay ...).
export function paymentMethods() {
  const list = (process.env.STRIPE_PAYMENT_METHODS || "card,grabpay")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => KNOWN_METHODS.has(item));
  return list.length ? [...new Set(list)] : ["card"];
}

// Semak kunci Stripe dalam .env.
export function stripeConfig() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !/^(sk|rk)_(test|live)_\w+$/.test(secretKey)) {
    throw new StripeConfigurationError("Payment setup is incomplete: STRIPE_SECRET_KEY is missing.");
  }
  return {
    secretKey,
    testMode: /^(sk|rk)_test_/.test(secretKey),
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || null,
    frontendUrl: frontendUrl(),
    methods: paymentMethods(),
    api: apiBase(),
  };
}

/** What the shop may show about payments (no secrets). */
export function stripePublicStatus() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const ready = /^(sk|rk)_(test|live)_\w+$/.test(key);
  return {
    ready,
    testMode: ready && /^(sk|rk)_test_/.test(key),
    methods: paymentMethods().map((id) => ({ id, label: METHOD_LABELS[id] ?? id })),
  };
}

/** Stripe's form encoding: a[b][0][c]=value. */
// Tukar data kepada format borang yang diterima Stripe.
function encode(params: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const key = prefix ? `${prefix}[${name}]` : name;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== null && typeof item === "object") encode(item as Record<string, unknown>, `${key}[${index}]`, out);
        else out.append(`${key}[${index}]`, String(item));
      });
    } else if (typeof value === "object") {
      encode(value as Record<string, unknown>, key, out);
    } else {
      out.append(key, String(value));
    }
  }
  return out;
}

// Fungsi asas untuk memanggil API Stripe dengan kunci rahsia.
async function stripe<T>(method: "GET" | "POST", path: string, params?: Record<string, unknown>): Promise<T> {
  const config = stripeConfig();
  const body = params && method === "POST" ? encode(params) : undefined;
  const query = params && method === "GET" ? `?${encode(params)}` : "";
  const response = await fetch(`${config.api}/v1/${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      "Stripe-Version": "2024-06-20",
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = result?.error ?? {};
    throw new StripeRequestError(String(error.message || `Stripe request failed (HTTP ${response.status})`), response.status, error.param, error.code);
  }
  return result as T;
}

export type CheckoutSession = {
  id: string;
  url: string | null;
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  currency: string | null;
  metadata: Record<string, string> | null;
  payment_method_types?: string[];
  payment_intent: string | { id: string; status?: string; payment_method?: { type?: string } | string | null } | null;
};

/** Amount in sen (RM 12.50 → 1250), exact from the stored decimal. */
export function amountInSen(amount: { toString(): string }) {
  const value = amount.toString();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid payment amount");
  const [whole = "0", fraction = ""] = value.split(".");
  const sen = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(sen) || sen <= 0) throw new Error("Invalid payment amount");
  return sen;
}

export type CheckoutInput = {
  kind: "order" | "booking";
  id: number;
  reference: string;
  description: string;
  amountSen: number;
  email: string;
  successPath: string;
  cancelPath: string;
  /** When the payment page closes (Stripe allows 30 minutes to 24 hours). */
  expiresInMinutes: number;
  /** Only these methods on the payment page (from chosenMethods()); default: all that are on. */
  methods?: string[];
};

/**
 * The method the customer picked in the shop ("card", "grabpay", …) as the
 * list for the payment page. Anything not turned on means "all methods".
 */
// Kaedah bayaran yang dipilih pelanggan (kad atau QR); jika tiada, semua kaedah.
export function chosenMethods(raw: unknown) {
  const all = paymentMethods();
  const id = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return all.includes(id) ? [id] : all;
}

/** True when an open session offers exactly these methods (so it can be reused). */
export function sameMethods(session: CheckoutSession, methods: string[]) {
  const offered = session.payment_method_types;
  if (!offered) return false;
  return [...offered].sort().join(",") === [...methods].sort().join(",");
}

// Cipta sesi Stripe Checkout dan pulangkan URL halaman bayaran.
export async function createCheckoutSession(input: CheckoutInput): Promise<CheckoutSession> {
  const config = stripeConfig();
  const methods = input.methods?.length ? input.methods : config.methods;
  const minutes = Math.min(24 * 60 - 5, Math.max(31, input.expiresInMinutes));
  const metadata = { kind: input.kind, id: String(input.id), reference: input.reference };
  const params = (methods: string[]) => ({
    mode: "payment",
    payment_method_types: methods,
    line_items: [{ quantity: 1, price_data: { currency: "myr", unit_amount: input.amountSen, product_data: { name: input.description.slice(0, 250) } } }],
    customer_email: input.email,
    client_reference_id: `${input.kind}-${input.id}`,
    metadata,
    payment_intent_data: { metadata, description: input.description.slice(0, 250) },
    success_url: `${config.frontendUrl}${input.successPath}${input.successPath.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.frontendUrl}${input.cancelPath}`,
    expires_at: Math.floor(Date.now() / 1000) + minutes * 60,
  });
  let session: CheckoutSession;
  try {
    session = await stripe<CheckoutSession>("POST", "checkout/sessions", params(methods));
  } catch (error) {
    // A wallet that isn't turned on in the Stripe account: still let customers pay by card.
    const methodProblem = error instanceof StripeRequestError && error.status === 400 && (error.param?.startsWith("payment_method_types") || /payment method/i.test(error.message));
    if (!methodProblem || (methods.length === 1 && methods[0] === "card")) throw error;
    console.warn(`Stripe refused payment methods ${methods.join(", ")} (${(error as Error).message}). Using card only; turn them on in the Stripe Dashboard.`);
    session = await stripe<CheckoutSession>("POST", "checkout/sessions", params(["card"]));
  }
  if (!session.url || new URL(session.url).origin !== STRIPE_CHECKOUT_ORIGIN || !/^cs_\w+$/.test(session.id)) {
    throw new StripeRequestError("Stripe returned an unexpected payment page", 502);
  }
  return session;
}

// Dapatkan semula sesi bayaran dari Stripe untuk semakan.
export function retrieveCheckoutSession(id: string) {
  if (!/^cs_\w+$/.test(id)) throw new StripeRequestError("Invalid session", 400);
  return stripe<CheckoutSession>("GET", `checkout/sessions/${id}`, { expand: ["payment_intent.payment_method"] });
}

/** The payment method a completed session was paid with (card, grabpay, …). */
export function sessionMethod(session: CheckoutSession) {
  const intent = session.payment_intent;
  if (!intent || typeof intent === "string") return null;
  const method = intent.payment_method;
  return method && typeof method === "object" && typeof method.type === "string" ? method.type.slice(0, 40) : null;
}

/** True only when Stripe says this exact session paid this exact amount for this record. */
export function sessionPaid(session: CheckoutSession, expected: { kind: "order" | "booking"; id: number; amountSen: number }) {
  return (
    session.status === "complete" &&
    session.payment_status === "paid" &&
    session.amount_total === expected.amountSen &&
    session.currency === "myr" &&
    session.metadata?.kind === expected.kind &&
    session.metadata?.id === String(expected.id)
  );
}

/** Close an open payment page so it can no longer be paid. Never throws. */
export async function expireCheckoutSession(id: string) {
  try {
    await stripe("POST", `checkout/sessions/${id}/expire`, {});
  } catch (error) {
    // Already complete / expired is fine.
    if (!(error instanceof StripeRequestError && error.status === 400)) {
      console.warn(`Stripe session ${id} not expired:`, error instanceof Error ? error.message : error);
    }
  }
}

/** Fire-and-forget: close each payment page after the database change has been committed. */
export function expireCheckoutSessions(ids: string[]) {
  for (const id of ids) void expireCheckoutSession(id);
}

/** Check a webhook's Stripe-Signature header (t=…,v1=…) against the raw body. */
export function verifyWebhookSignature(rawBody: Buffer, header: string | undefined, secret: string, toleranceSeconds = 300) {
  if (!header) return false;
  const parts = header.split(",").map((part) => part.split("=") as [string, string?]);
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  const signatures = parts.filter(([key, value]) => key === "v1" && value && /^[a-f0-9]{64}$/.test(value)).map(([, value]) => Buffer.from(value!, "hex"));
  if (!Number.isFinite(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest();
  return signatures.some((signature) => signature.length === expected.length && timingSafeEqual(signature, expected));
}
