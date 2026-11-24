import { API_URL } from "@/lib/config";

export type ChatSender = "CUSTOMER" | "ADMIN";

export type ChatMessage = {
  id: number;
  sender: ChatSender;
  body: string;
  readAt: string | null;
  createdAt: string;
  adminName: string | null;
};

export type ChatSettings = { whatsappNumber: string | null; replyHours: string; welcome: string };

export type ChatCustomer = { id: number; name: string; email: string; phone: string | null; avatarUrl: string | null };

export type ChatThreadSummary = {
  id: number;
  lastMessageAt: string;
  customer: ChatCustomer;
  lastMessage: { body: string; sender: ChatSender; createdAt: string } | null;
  unread: number;
};

export class ChatError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

function token(kind: "customer" | "admin") {
  try {
    return localStorage.getItem(kind === "admin" ? "adminToken" : "customerToken");
  } catch {
    return null;
  }
}

async function call<T>(kind: "customer" | "admin" | "public", path: string, init: RequestInit = {}): Promise<T> {
  const auth = kind === "public" ? null : token(kind);
  if (kind !== "public" && !auth) throw new ChatError("Please sign in to chat.", 401);
  const response = await fetch(`${API_URL}/api${path}`, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...init.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ChatError(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Something went wrong", response.status);
  }
  return result as T;
}

/* Customer */
export const getChatSettings = (signal?: AbortSignal) => call<{ data: ChatSettings }>("public", "/chat/settings", { signal }).then((r) => r.data);
export const getMyChat = (after?: number) => call<{ data: ChatMessage[]; unread: number }>("customer", `/chat${after ? `?after=${after}` : ""}`);
export const getMyChatUnread = () => call<{ unread: number }>("customer", "/chat/unread").then((r) => r.unread);
export const sendMyChat = (body: string) => call<{ data: ChatMessage }>("customer", "/chat", { method: "POST", body: JSON.stringify({ body }) }).then((r) => r.data);
export const markMyChatRead = () => call<{ unread: number }>("customer", "/chat/read", { method: "POST" });

/* Office */
export const getChatThreads = (q = "") => call<{ data: ChatThreadSummary[] }>("admin", `/admin/chat${q ? `?q=${encodeURIComponent(q)}` : ""}`).then((r) => r.data);
export const getChatWaiting = () => call<{ unread: number }>("admin", "/admin/chat/unread").then((r) => r.unread);
export const getChatThread = (id: number, after?: number) =>
  call<{ data: { id: number; customer: ChatCustomer; messages: ChatMessage[] } }>("admin", `/admin/chat/${id}${after ? `?after=${after}` : ""}`).then((r) => r.data);
export const sendChatReply = (id: number, body: string) => call<{ data: ChatMessage }>("admin", `/admin/chat/${id}`, { method: "POST", body: JSON.stringify({ body }) }).then((r) => r.data);
export const markChatThreadRead = (id: number) => call<{ success: true }>("admin", `/admin/chat/${id}/read`, { method: "POST" });
export const getAdminChatSettings = () => call<{ data: ChatSettings }>("admin", "/admin/chat/settings").then((r) => r.data);
export const saveChatSettings = (settings: { whatsappNumber: string; replyHours: string; welcome: string }) =>
  call<{ data: ChatSettings }>("admin", "/admin/chat/settings", { method: "PUT", body: JSON.stringify(settings) }).then((r) => r.data);

/** WhatsApp link with a ready-made first message. */
export function whatsappLink(number: string, text: string) {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function chatTime(timestamp: string) {
  const date = new Date(timestamp);
  const sameDay = new Date().toDateString() === date.toDateString();
  return new Intl.DateTimeFormat("en-MY", {
    ...(sameDay ? {} : { day: "numeric", month: "short" }),
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kuala_Lumpur",
  }).format(date);
}

/** Event other parts of the page fire to open the chat box. */
export const OPEN_CHAT_EVENT = "lakoh:open-chat";
export function openChat() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_CHAT_EVENT));
}
