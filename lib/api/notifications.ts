// API NOTIFIKASI (loceng) untuk pelanggan dan admin.
import { API_URL } from "@/lib/config";

export type NotificationAudience = "customer" | "admin";

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationList = { data: AppNotification[]; unread: number };

/** Fired after something that may have created a notification, so the bell refreshes now. */
export const NOTIFICATIONS_REFRESH_EVENT = "lakoh:notifications-refresh";

// Minta komponen loceng memuat semula senarai notifikasi.
export function refreshNotifications() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
}

export class NotificationError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

function tokenFor(audience: NotificationAudience) {
  try {
    return localStorage.getItem(audience === "admin" ? "adminToken" : "customerToken");
  } catch {
    return null;
  }
}

const base = (audience: NotificationAudience) => `${API_URL}/api/${audience === "admin" ? "admin/" : ""}notifications`;

async function send<T>(audience: NotificationAudience, path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenFor(audience);
  if (!token) throw new NotificationError("Not signed in", 401);
  const response = await fetch(`${base(audience)}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new NotificationError(result?.message || "Unable to load notifications", response.status);
  }
  return result as T;
}

export function hasNotificationToken(audience: NotificationAudience) {
  return Boolean(tokenFor(audience));
}

// Dapatkan senarai notifikasi terkini.
export function getNotifications(audience: NotificationAudience, limit = 20, signal?: AbortSignal) {
  return send<NotificationList>(audience, `?limit=${limit}`, { signal, cache: "no-store" });
}

/** Mark these notifications (or all of them) as read. Returns the new unread count. */
// Tandakan notifikasi sebagai dibaca.
export async function markNotificationsRead(audience: NotificationAudience, ids?: number[]) {
  const result = await send<{ unread: number }>(audience, "/read", { method: "POST", body: JSON.stringify(ids ? { ids } : {}) });
  return result.unread;
}

// Tukar masa kepada teks ringkas, contoh '5 min ago'.
export function timeAgo(timestamp: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(timestamp).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(timestamp));
}
