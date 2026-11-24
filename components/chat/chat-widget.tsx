"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2, MessageCircle, Phone, SendHorizontal, X } from "lucide-react";

import { useStoredCustomer } from "@/components/account/account-shell";
import {
  ChatError,
  chatTime,
  getChatSettings,
  getMyChat,
  getMyChatUnread,
  markMyChatRead,
  OPEN_CHAT_EVENT,
  sendMyChat,
  whatsappLink,
  type ChatMessage,
  type ChatSettings,
} from "@/lib/api/chat";
import { cn } from "@/lib/utils";

// While open, new replies show within a few seconds; closed, the badge updates every half minute.
const OPEN_POLL_MS = 5_000;
const CLOSED_POLL_MS = 30_000;
const MAX_LENGTH = 1000;

function hasToken() {
  try {
    return Boolean(localStorage.getItem("customerToken"));
  } catch {
    return false;
  }
}

/**
 * Floating "Chat with us" button and chat box for the store. Signed-in
 * customers talk to the office here; anyone can continue on WhatsApp.
 */
export function ChatWidget() {
  const pathname = usePathname();
  const search = useSearchParams();
  const customer = useStoredCustomer();
  const signedIn = Boolean(customer.email || customer.name);

  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastId = messages.at(-1)?.id;

  // Another customer signed in on this browser: forget the previous conversation.
  const who = customer.email ?? "";
  const [owner, setOwner] = useState(who);
  if (owner !== who) {
    setOwner(who);
    setMessages([]);
    setLoaded(false);
    setUnread(0);
    setOpen(false);
  }
  const lastIdRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    lastIdRef.current = lastId;
  }, [lastId]);

  useEffect(() => {
    const controller = new AbortController();
    getChatSettings(controller.signal).then(setSettings).catch(() => {});
    return () => controller.abort();
  }, []);

  // ?chat=open (link in the "new reply" notification) and openChat() from other buttons.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the URL once
    if (search.get("chat") === "open") setOpen(true);
  }, [search]);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_CHAT_EVENT, show);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, show);
  }, []);

  // Closed: keep the unread badge fresh.
  useEffect(() => {
    if (open || !signedIn) return;
    const check = () => {
      if (document.visibilityState === "visible" && hasToken()) getMyChatUnread().then(setUnread).catch(() => {});
    };
    check();
    const timer = window.setInterval(check, CLOSED_POLL_MS);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [open, signedIn]);

  const markRead = useCallback(() => {
    setUnread(0);
    markMyChatRead().catch(() => {});
  }, []);

  // Open: load the conversation, then fetch anything new every few seconds.
  useEffect(() => {
    if (!open || !signedIn || !hasToken()) return;
    let active = true;
    const load = (after?: number) =>
      getMyChat(after)
        .then((result) => {
          if (!active) return;
          setLoaded(true);
          if (after) {
            if (result.data.length) setMessages((current) => [...current, ...result.data.filter((message) => !current.some((old) => old.id === message.id))]);
          } else setMessages(result.data);
          if (result.unread) markRead();
        })
        .catch((err) => {
          if (active && err instanceof ChatError && err.status === 401) setError(err.message);
        });
    if (!loaded) void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(lastIdRef.current);
    }, OPEN_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only when opened/closed or the sign-in changes
  }, [open, signedIn]);

  // Keep the newest message in view.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, open]);

  useEffect(() => {
    if (open && signedIn) inputRef.current?.focus();
  }, [open, signedIn]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await sendMyChat(body);
      setMessages((current) => [...current, message]);
      setDraft("");
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  const whatsapp = settings?.whatsappNumber
    ? whatsappLink(settings.whatsappNumber, `Hi Lakoh Sport${customer.name ? `, I'm ${customer.name}` : ""}. `)
    : null;
  // The designer has its own bar at the bottom on phones: sit above it there.
  const raised = pathname.startsWith("/jersey-designer");

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="Chat with Lakoh Sport"
          className={cn(
            "fixed right-3 z-50 flex w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:right-5",
            raised ? "bottom-40 h-[min(32rem,calc(100dvh-12rem))] lg:bottom-24" : "bottom-24 h-[min(32rem,calc(100dvh-8rem))]"
          )}
        >
          {/* Header */}
          <header className="bg-stadium flex items-center gap-3 px-4 py-3">
            {/* The office's profile picture: the Lakoh runner, white on dark with a lime ring. */}
            <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-ink ring-2 ring-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/chat-avatar.png" alt="Lakoh Sport" className="size-6 object-contain" />
              <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-emerald-400 ring-2 ring-ink" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-lg font-bold uppercase leading-tight">Lakoh Sport</p>
              <p className="truncate text-xs text-ink-muted">Replies {settings?.replyHours ?? "during opening hours"}</p>
            </div>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-ink-muted hover:bg-white/10 hover:text-ink-foreground">
              <X className="size-5" />
            </button>
          </header>

          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 border-b bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
            >
              <Phone className="size-3.5" /> Prefer WhatsApp? Continue there
            </a>
          )}

          {/* Messages */}
          <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 px-3 py-4">
            <Bubble mine={false} name="Lakoh Sport">
              {settings?.welcome ?? "Hi! How can we help?"}
            </Bubble>
            {signedIn && !loaded && (
              <p className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> Loading messages…
              </p>
            )}
            {messages.map((message) => (
              <Bubble key={message.id} mine={message.sender === "CUSTOMER"} name={message.sender === "ADMIN" ? message.adminName ?? "Lakoh Sport" : undefined} time={message.createdAt} seen={message.sender === "CUSTOMER" && Boolean(message.readAt)}>
                {message.body}
              </Bubble>
            ))}
            {signedIn && loaded && messages.length > 0 && messages.at(-1)?.sender === "CUSTOMER" && !messages.at(-1)?.readAt && (
              <p className="pt-1 text-center text-[11px] text-muted-foreground">We&apos;ll reply here. You&apos;ll also see it in your notifications.</p>
            )}
          </div>

          {/* Composer */}
          {signedIn ? (
            <form
              className="border-t bg-card p-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              {error && <p role="alert" className="mb-1.5 px-1 text-xs text-destructive">{error}</p>}
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={draft}
                  maxLength={MAX_LENGTH}
                  aria-label="Message"
                  placeholder="Type a message…"
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [field-sizing:content]"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={!draft.trim() || sending}
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground transition-opacity hover:bg-brand/85 disabled:opacity-40"
                >
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-2 border-t bg-card p-3 text-center">
              <p className="text-sm text-muted-foreground">Sign in to chat with our team and keep the conversation in your account.</p>
              <Link
                href={`/login?redirect=${encodeURIComponent(`${pathname}?chat=open`)}`}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand text-sm font-semibold text-brand-foreground hover:bg-brand/85"
              >
                Sign in to chat
              </Link>
            </div>
          )}
        </section>
      )}

      <button
        type="button"
        aria-label={open ? "Close chat" : unread ? `Chat with us (${unread} new)` : "Chat with us"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "fixed right-4 z-50 flex size-14 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-lg shadow-black/25 ring-4 ring-background/60 transition-transform hover:scale-105 sm:right-5",
          raised ? "bottom-24 lg:bottom-5" : "bottom-5"
        )}
      >
        {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
        {!open && unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-brand ring-2 ring-background">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    </>
  );
}

function Bubble({ mine, name, time, seen, children }: { mine: boolean; name?: string; time?: string; seen?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
      {name && <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">{name}</span>}
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm leading-relaxed",
          mine ? "rounded-br-md bg-brand text-brand-foreground" : "rounded-bl-md border bg-card"
        )}
      >
        {children}
      </div>
      {time && (
        <span className="mt-0.5 px-1 text-[10px] text-muted-foreground">
          {chatTime(time)}
          {seen ? " · Seen" : ""}
        </span>
      )}
    </div>
  );
}
