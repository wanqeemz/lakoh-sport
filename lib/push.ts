// NOTIFIKASI PUSH (PWA): hidupkan/matikan notifikasi di telefon atau komputer.
import { API_URL } from "@/lib/config";

/**
 * Phone notifications (web push) for this device. The service worker (public/sw.js)
 * shows them; the backend sends the same messages as the bell to every device a
 * person turned on. Browser-only helpers: call them from event handlers/effects.
 */
export type PushAudience = "customer" | "admin";

export type PushStatus =
  | "loading"
  /** Browser can't show web notifications. */
  | "unsupported"
  /** iPhone/iPad in Safari: works only from the app on the Home Screen. */
  | "needs-install"
  /** No service worker here (e.g. `next dev`, or the site isn't on HTTPS). */
  | "unavailable"
  /** The person said no; only the browser/phone settings can undo that. */
  | "blocked"
  | "off"
  | "on";

const TOKEN_KEY: Record<PushAudience, string> = { customer: "customerToken", admin: "adminToken" };
const ROUTE: Record<PushAudience, string> = { customer: "/api/push", admin: "/api/admin/push" };

function token(audience: PushAudience) {
  try {
    return localStorage.getItem(TOKEN_KEY[audience]);
  } catch {
    return null;
  }
}

function isIos() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function base64UrlToBytes(value: string) {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

async function currentRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

// Status push semasa (disokong, dibenarkan, aktif).
export async function getPushStatus(): Promise<PushStatus> {
  const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!capable) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await currentRegistration();
  if (!registration) return "unavailable";
  const subscription = await registration.pushManager.getSubscription();
  return subscription && Notification.permission === "granted" ? "on" : "off";
}

async function send(audience: PushAudience, path: string, body: unknown, auth = token(audience)) {
  if (!auth) throw new Error("Please log in again.");
  const response = await fetch(`${API_URL}${ROUTE[audience]}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` },
    body: JSON.stringify(body),
    keepalive: true,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong. Please try again.");
}

/** Turn notifications on for this device (asks the person for permission). Call from a click. */
// Hidupkan push: minta kebenaran, daftar dengan pelayar dan hantar ke backend.
export async function enablePush(audience: PushAudience): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications are blocked for this site." : "Notifications were not allowed.");

  const keyResponse = await fetch(`${API_URL}/api/push/public-key`, { cache: "no-store" });
  const keyResult = await keyResponse.json().catch(() => null);
  if (!keyResponse.ok || !keyResult?.publicKey) throw new Error(keyResult?.message || "Phone notifications are not set up yet.");
  const applicationServerKey = base64UrlToBytes(keyResult.publicKey);

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  // Made with another key (the server's keys changed): start again.
  const oldKey = subscription?.options.applicationServerKey;
  if (subscription && oldKey && !sameBytes(new Uint8Array(oldKey), applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await send(audience, "/subscribe", { subscription: subscription.toJSON() });
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Turn notifications off for this device. */
// Matikan push pada peranti ini.
export async function disablePush(audience: PushAudience, auth = token(audience)): Promise<void> {
  const registration = await currentRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await send(audience, "/unsubscribe", { endpoint: subscription.endpoint }, auth).catch(() => undefined);
  await subscription.unsubscribe();
}

/** While notifications are on, tell the server again which account this device belongs to. */
export async function refreshPush(audience: PushAudience): Promise<void> {
  if (!token(audience) || !("Notification" in window) || Notification.permission !== "granted") return;
  const registration = await currentRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) await send(audience, "/subscribe", { subscription: subscription.toJSON() }).catch(() => undefined);
}

/** Stop this browser getting notifications at all (no account needed): its push address stops working. */
export function dropBrowserPush(): void {
  try {
    void currentRegistration()
      .then((registration) => registration?.pushManager.getSubscription())
      .then((subscription) => subscription?.unsubscribe())
      .catch(() => undefined);
  } catch {
    // No service worker here.
  }
}

/**
 * On log out: this device stops getting that person's notifications. Call it
 * before the login token is removed. Never throws, never waits for the network.
 */
export function forgetPushDevice(audience: PushAudience): void {
  try {
    // The token is read now: the caller removes it right after this.
    void disablePush(audience, token(audience)).catch(() => undefined);
  } catch {
    // No service worker or storage here: nothing to forget.
  }
}
