// WEB PUSH (notifikasi PWA ke skrin telefon) menggunakan kunci VAPID.
import webpush, { WebPushError } from "web-push";

import prisma from "../config/prisma";

/**
 * Web push (PWA notifications): the same messages as the bell, sent to every
 * device where the customer or office user turned notifications on, so they show
 * on the phone's lock screen. Best effort, like the bell: it never throws.
 *
 *   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY   made once with web-push (see .env.push.example)
 *   VAPID_SUBJECT                          mailto: or https: contact for push services
 *
 * Without the keys, push is simply off.
 */

export type PushOwner = { customerId: number } | { adminId: number };

export type PushMessage = {
  title: string;
  body: string;
  /** Site path opened when the notification is tapped. */
  link?: string | null | undefined;
  /** Same tag = the newer notification replaces the older one on the device. */
  tag?: string | undefined;
};

/** Each person keeps up to this many devices; the oldest goes when a new one is added. */
// MAX_DEVICES: paling banyak 10 peranti (telefon/komputer) boleh menerima notifikasi bagi setiap akaun.
export const MAX_DEVICES = 10;

// Push services browsers use. Subscriptions must point at one of them, so the
// server can't be made to send requests anywhere else.
const PUSH_HOSTS = [".googleapis.com", ".push.apple.com", ".mozilla.com", ".mozaws.net", ".notify.windows.com"];

// Keselamatan: hanya hantar ke pelayan push yang sah (Google, Mozilla, Apple, Microsoft).
// FUNGSI: isPushServiceUrl - alamat langganan mesti HTTPS dan milik perkhidmatan push yang dikenali (Google, Mozilla, Apple, Microsoft); alamat lain ditolak.
export function isPushServiceUrl(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && PUSH_HOSTS.some((host) => url.hostname.endsWith(host));
  } catch {
    return false;
  }
}

let configured: boolean | null = null;

/** Public key for the browser (null when push isn't set up). */
// FUNGSI: pushPublicKey - kunci awam VAPID yang pelayar perlukan untuk melanggan notifikasi; null jika push belum ditetapkan.
export function pushPublicKey(): string | null {
  return pushReady() ? process.env.VAPID_PUBLIC_KEY!.trim() : null;
}

/**
 * FUNGSI: pushReady
 * APA: Sediakan web-push dengan kunci VAPID dari .env (sekali sahaja). VAPID membuktikan kepada perkhidmatan push
 *   bahawa notifikasi datang daripada server kita. Jika kunci tiada atau salah, push dimatikan tanpa menjejaskan sistem lain.
 */
function pushReady() {
  if (configured !== null) return configured;
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:noreply@example.com";
  if (!publicKey || !privateKey) return (configured = false);
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } catch (error) {
    console.error("Web push is off: the VAPID settings are not valid.", error);
    configured = false;
  }
  return configured;
}

type Subscription = { id: number; endpoint: string; p256dh: string; auth: string };

// Hantar satu mesej ke satu peranti; padam langganan yang sudah tidak sah.
/**
 * FUNGSI: deliver
 * APA: Hantar satu notifikasi ke satu peranti. Notifikasi disimpan oleh perkhidmatan push sehingga 24 jam (TTL)
 *   jika peranti sedang mati. Jika jawapan 404/410 (pengguna mematikan notifikasi atau membuang app),
 *   langganan itu dipadam supaya tidak dicuba lagi.
 */
async function deliver(subscription: Subscription, payload: string) {
  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      payload,
      { TTL: 60 * 60 * 24, urgency: "normal", timeout: 10_000 }
    );
    await prisma.pushSubscription.update({ where: { id: subscription.id }, data: { lastSentAt: new Date() } }).catch(() => undefined);
  } catch (error) {
    // 404 / 410: the device turned notifications off or the app was removed.
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
      await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
      return;
    }
    console.error(`Web push to subscription ${subscription.id} failed:`, error instanceof WebPushError ? `${error.statusCode} ${error.body}` : error);
  }
}

/** Send a notification to every device of one customer or office user. */
// Hantar notifikasi ke semua peranti seorang pelanggan atau admin.
// FUNGSI: sendPush - hantar notifikasi ke SEMUA peranti seorang pelanggan atau staf (atau satu peranti sahaja, untuk notifikasi ujian).
export async function sendPush(owner: PushOwner, message: PushMessage, only?: { endpoint: string }): Promise<void> {
  if (!pushReady()) return;
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: { ...owner, ...(only ? { endpoint: only.endpoint } : {}) },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    if (!subscriptions.length) return;
    const payload = JSON.stringify({
      title: message.title,
      body: message.body,
      url: message.link || "/",
      tag: message.tag,
    });
    await Promise.all(subscriptions.map((subscription) => deliver(subscription, payload)));
  } catch (error) {
    console.error("Web push failed:", error);
  }
}
