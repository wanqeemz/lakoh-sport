// API BAYARAN STRIPE: mula bayaran dan semak status selepas pelanggan kembali.
import { API_URL } from "@/lib/config";

/** Customers pay on Stripe's own checkout page (card or a QR wallet). */
export const STRIPE_CHECKOUT_ORIGIN = "https://checkout.stripe.com";

export type PaymentMethodInfo = { id: string; label: string };
export type StripeStatus = { ready: boolean; testMode: boolean; methods: PaymentMethodInfo[] };

/** Only ever send the customer to Stripe's checkout page. */
// Keselamatan: pastikan URL bayaran benar-benar halaman Stripe.
export function checkedCheckoutUrl(raw: unknown) {
  if (typeof raw !== "string") throw new Error("Invalid payment page.");
  const url = new URL(raw);
  if (url.origin !== STRIPE_CHECKOUT_ORIGIN) throw new Error("Invalid payment page.");
  return url.href;
}

let statusCache: Promise<StripeStatus> | null = null;

/** Which payment methods are on (cached for the visit). */
export function getStripeStatus(): Promise<StripeStatus> {
  statusCache ??= fetch(`${API_URL}/api/payments/stripe/config`, { cache: "no-store" })
    .then((response) => response.json())
    .then((result) => result.data as StripeStatus)
    .catch(() => {
      statusCache = null;
      return { ready: false, testMode: false, methods: [{ id: "card", label: "Card" }] };
    });
  return statusCache;
}

// Minta backend cipta halaman bayaran Stripe dan pulangkan URLnya.
// method: "card", "grabpay", … (only that one on Stripe's page); empty = all methods.
export async function startStripePayment(token: string, orderId: number, method?: string) {
  const response = await fetch(`${API_URL}/api/orders/${orderId}/payments/stripe`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(method ? { method } : {}),
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to start the payment.");
  return checkedCheckoutUrl(result.data?.paymentUrl);
}

export type PaymentCheck = { orderId: number; paymentStatus: "PAID" | "UNPAID" | "REFUNDED" | "FAILED"; state: "paid" | "processing" | "open" | "expired" | "none" };

// Semak dengan backend sama ada pesanan sudah dibayar.
export async function verifyStripePayment(token: string, orderId: number, sessionId?: string | null): Promise<PaymentCheck> {
  const response = await fetch(`${API_URL}/api/orders/${orderId}/payments/stripe/verify`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(sessionId ? { sessionId } : {}),
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to check the payment.");
  return result.data as PaymentCheck;
}
