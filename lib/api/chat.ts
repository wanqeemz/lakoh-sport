// API CHAT: perbualan pelanggan dengan Office (mesej, lampiran, status dibaca).
import { API_URL } from "@/lib/config";

export type ChatSender = "CUSTOMER" | "ADMIN";
export type ChatThreadStatus = "OPEN" | "CLOSED";

export type ChatAttachment = { url: string; name: string; type: string; size: number };

export type ChatMessage = {
  id: number;
  sender: ChatSender;
  body: string;
  attachment: ChatAttachment | null;
  readAt: string | null;
  createdAt: string;
  adminName: string | null;
};

/** `online`: an admin has the office open right now (store chat box only). */
export type ChatSettings = { whatsappNumber: string | null; replyHours: string; welcome: string; online?: boolean };

export type ChatCustomer = { id: number; name: string; email: string; phone: string | null; avatarUrl: string | null };

/** One conversation (customer side). */
export type ChatThread = {
  id: number;
  subject: string | null;
  status: ChatThreadStatus;
  closedAt: string | null;
  lastMessageAt: string;
  createdAt: string;
  lastMessage: { body: string; sender: ChatSender; createdAt: string } | null;
  unread: number;
};

/** One conversation in the office inbox. */
export type ChatThreadSummary = ChatThread & { customer: ChatCustomer };

export class ChatError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Files the chat accepts (the server checks the content too). */
export const CHAT_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip";
export const CHAT_MAX_FILE_BYTES = 10 * 1024 * 1024;

function token(kind: "customer" | "admin") {
  try {
    return localStorage.getItem(kind === "admin" ? "adminToken" : "customerToken");
  } catch {
    return null;
  }
}

// Fungsi asas untuk memanggil API chat (pelanggan, admin atau awam).
async function call<T>(kind: "customer" | "admin" | "public", path: string, init: RequestInit = {}): Promise<T> {
  const auth = kind === "public" ? null : token(kind);
  if (kind !== "public" && !auth) throw new ChatError("Please sign in to chat.", 401);
  const isForm = init.body instanceof FormData;
  const response = await fetch(`${API_URL}/api${path}`, {
    cache: "no-store",
    ...init,
    headers: { ...(isForm ? {} : { "Content-Type": "application/json" }), ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...init.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ChatError(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Something went wrong", response.status);
  }
  return result as T;
}

/** JSON for text only, multipart when a file is attached. */
function messageBody(body: string, file?: File | null): BodyInit {
  if (!file) return JSON.stringify({ body });
  const form = new FormData();
  form.append("body", body);
  form.append("file", file);
  return form;
}

/* Customer */
// --- Fungsi untuk pelanggan ---
export const getChatSettings = (signal?: AbortSignal) => call<{ data: ChatSettings }>("public", "/chat/settings", { signal }).then((r) => r.data);
export const getMyChatUnread = () => call<{ unread: number }>("customer", "/chat/unread").then((r) => r.unread);
export const getMyThreads = () => call<{ data: ChatThread[] }>("customer", "/chat/threads").then((r) => r.data);
export const startMyThread = (input: { subject?: string; body?: string }) =>
  call<{ data: ChatThread }>("customer", "/chat/threads", { method: "POST", body: JSON.stringify(input) }).then((r) => r.data);
export const getMyThread = (id: number, after?: number) =>
  call<{ data: { thread: ChatThread; messages: ChatMessage[] } }>("customer", `/chat/threads/${id}${after ? `?after=${after}` : ""}`).then((r) => r.data);
export const sendMyMessage = (id: number, body: string, file?: File | null) =>
  call<{ data: ChatMessage }>("customer", `/chat/threads/${id}/messages`, { method: "POST", body: messageBody(body, file) }).then((r) => r.data);
export const markMyThreadRead = (id: number) => call<{ success: true }>("customer", `/chat/threads/${id}/read`, { method: "POST" });
export const closeMyThread = (id: number) => call<{ data: ChatThread }>("customer", `/chat/threads/${id}/close`, { method: "POST" }).then((r) => r.data);

/* Office */
// --- Fungsi untuk Office ---
export const getChatThreads = (q = "", status: ChatThreadStatus | "" = "") => {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  const query = params.toString();
  return call<{ data: ChatThreadSummary[] }>("admin", `/admin/chat${query ? `?${query}` : ""}`).then((r) => r.data);
};
export const getChatWaiting = () => call<{ unread: number }>("admin", "/admin/chat/unread").then((r) => r.unread);
export const getChatThread = (id: number, after?: number) =>
  call<{
    data: { thread: ChatThreadSummary; others: { id: number; subject: string | null; status: ChatThreadStatus; lastMessageAt: string }[]; messages: ChatMessage[] };
  }>("admin", `/admin/chat/${id}${after ? `?after=${after}` : ""}`).then((r) => r.data);
export const sendChatReply = (id: number, body: string, file?: File | null) =>
  call<{ data: ChatMessage }>("admin", `/admin/chat/${id}`, { method: "POST", body: messageBody(body, file) }).then((r) => r.data);
export const markChatThreadRead = (id: number) => call<{ success: true }>("admin", `/admin/chat/${id}/read`, { method: "POST" });
export const setChatThreadStatus = (id: number, status: ChatThreadStatus) =>
  call<{ data: ChatThreadSummary }>("admin", `/admin/chat/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }).then((r) => r.data);
export const getAdminChatSettings = () => call<{ data: ChatSettings }>("admin", "/admin/chat/settings").then((r) => r.data);
export const saveChatSettings = (settings: { whatsappNumber: string; replyHours: string; welcome: string }) =>
  call<{ data: ChatSettings }>("admin", "/admin/chat/settings", { method: "PUT", body: JSON.stringify(settings) }).then((r) => r.data);

/** WhatsApp link with a ready-made first message. */
// Pautan WhatsApp dengan mesej siap ditulis.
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

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Event other parts of the page fire to open the chat box. */
export const OPEN_CHAT_EVENT = "lakoh:open-chat";
export function openChat() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_CHAT_EVENT));
}
