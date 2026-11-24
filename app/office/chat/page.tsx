"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Mail, MessagesSquare, Phone, Search, SendHorizontal } from "lucide-react";

import { Card } from "@/components/ui/card";
import { CustomerAvatar } from "@/components/account/account-shell";
import {
  chatTime,
  getChatThread,
  getChatThreads,
  markChatThreadRead,
  sendChatReply,
  whatsappLink,
  type ChatCustomer,
  type ChatMessage,
  type ChatThreadSummary,
} from "@/lib/api/chat";
import { refreshNotifications } from "@/lib/api/notifications";
import { cn } from "@/lib/utils";

const LIST_POLL_MS = 10_000;
const THREAD_POLL_MS = 5_000;

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <Inbox />
    </Suspense>
  );
}

/** Office > Messages: every customer conversation, newest first, and the reply box. */
function Inbox() {
  const router = useRouter();
  const search = useSearchParams();
  const selectedId = Number(search.get("thread")) || null;
  const customerParam = Number(search.get("customer")) || null;

  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const loadThreads = useCallback(
    () =>
      getChatThreads(query)
        .then((data) => {
          setThreads(data);
          setLoaded(true);
          setError("");
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Unable to load conversations")),
    [query]
  );

  useEffect(() => {
    const first = window.setTimeout(loadThreads, query ? 300 : 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadThreads();
    }, LIST_POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [loadThreads, query]);

  // Opened from a notification (?customer=id): jump to that customer's conversation.
  useEffect(() => {
    if (!customerParam || selectedId) return;
    const match = threads.find((thread) => thread.customer.id === customerParam);
    if (match) router.replace(`/office/chat?thread=${match.id}`);
  }, [customerParam, selectedId, threads, router]);

  const selected = threads.find((thread) => thread.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold uppercase">
          <MessagesSquare className="size-6" /> Messages
        </h1>
        <p className="text-sm text-muted-foreground">Chats from the store&apos;s &quot;Chat with us&quot; button. Customers see your first name on replies.</p>
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <Card className="grid h-[calc(100dvh-13rem)] min-h-[28rem] grid-cols-1 gap-0 overflow-hidden p-0 md:grid-cols-[320px_minmax(0,1fr)]">
        {/* Conversation list */}
        <aside className={cn("flex min-h-0 flex-col border-r", selectedId && "hidden md:flex")}>
          <div className="border-b p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name or email"
                aria-label="Search conversations"
                className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm"
              />
            </label>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {!loaded ? (
              <li className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </li>
            ) : threads.length === 0 ? (
              <li className="p-6 text-center text-sm text-muted-foreground">{query ? "No matches." : "No messages yet."}</li>
            ) : (
              threads.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/office/chat?thread=${thread.id}`}
                    className={cn(
                      "flex gap-3 border-b px-3 py-3 transition-colors hover:bg-muted/60",
                      thread.id === selectedId && "bg-muted"
                    )}
                  >
                    <CustomerAvatar name={thread.customer.name} avatarUrl={thread.customer.avatarUrl} className="size-10 shrink-0 text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-sm", thread.unread ? "font-bold" : "font-medium")}>{thread.customer.name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{chatTime(thread.lastMessageAt)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn("line-clamp-1 flex-1 text-xs", thread.unread ? "text-foreground" : "text-muted-foreground")}>
                          {thread.lastMessage?.sender === "ADMIN" && "You: "}
                          {thread.lastMessage?.body ?? ""}
                        </span>
                        {thread.unread > 0 && (
                          <span className="rounded-full bg-brand px-1.5 py-px text-[11px] font-bold text-brand-foreground">{thread.unread}</span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </aside>

        {/* Conversation */}
        {selectedId ? (
          <Conversation key={selectedId} threadId={selectedId} customer={selected?.customer ?? null} onChanged={loadThreads} />
        ) : (
          <div className="hidden flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground md:flex">
            <MessagesSquare className="size-10 opacity-40" />
            <p className="text-sm">Choose a conversation to read and reply.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

function Conversation({ threadId, customer: listed, onChanged }: { threadId: number; customer: ChatCustomer | null; onChanged: () => void }) {
  const [customer, setCustomer] = useState<ChatCustomer | null>(listed);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const load = (after?: number) =>
      getChatThread(threadId, after)
        .then((data) => {
          if (!active) return;
          setCustomer(data.customer);
          setLoaded(true);
          if (data.messages.length) {
            setMessages((current) => (after ? [...current, ...data.messages.filter((m) => !current.some((old) => old.id === m.id))] : data.messages));
            lastId.current = data.messages.at(-1)?.id ?? lastId.current;
            if (data.messages.some((message) => message.sender === "CUSTOMER" && !message.readAt)) {
              markChatThreadRead(threadId)
                .then(() => {
                  onChanged();
                  refreshNotifications();
                })
                .catch(() => {});
            }
          }
        })
        .catch((err) => active && setError(err instanceof Error ? err.message : "Unable to load the conversation"));
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(lastId.current);
    }, THREAD_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [threadId, onChanged]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await sendChatReply(threadId, body);
      setMessages((current) => [...current, message]);
      lastId.current = message.id;
      setDraft("");
      onChanged();
      refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send the reply");
    } finally {
      setSending(false);
    }
  }

  const phone = customer?.phone?.replace(/\D/g, "");
  const whatsappNumber = phone ? (phone.startsWith("0") ? `6${phone}` : phone) : null;

  return (
    <section className="flex min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/office/chat" aria-label="Back to conversations" className="rounded-md p-1 hover:bg-muted md:hidden">
          <ArrowLeft className="size-5" />
        </Link>
        {customer && <CustomerAvatar name={customer.name} avatarUrl={customer.avatarUrl} className="size-9 text-xs" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{customer?.name ?? "Customer"}</p>
          {customer && (
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1 hover:underline">
                <Mail className="size-3" /> {customer.email}
              </a>
              {customer.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3" /> {customer.phone}
                </span>
              )}
            </p>
          )}
        </div>
        {whatsappNumber && (
          <a
            href={whatsappLink(whatsappNumber, `Hi ${customer?.name ?? ""}, this is Lakoh Sport. `)}
            target="_blank"
            rel="noreferrer"
            className="hidden shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted sm:inline-flex"
          >
            WhatsApp
          </a>
        )}
        {customer && (
          <Link href={`/office/customers/${customer.id}`} className="shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
            Customer
          </Link>
        )}
      </header>

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 p-4">
        {!loaded ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </p>
        ) : (
          messages.map((message) => {
            const mine = message.sender === "ADMIN";
            return (
              <div key={message.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[75%] whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm",
                    mine ? "rounded-br-md bg-brand text-brand-foreground" : "rounded-bl-md border bg-card"
                  )}
                >
                  {message.body}
                </div>
                <span className="mt-0.5 px-1 text-[10px] text-muted-foreground">
                  {mine && message.adminName ? `${message.adminName} · ` : ""}
                  {chatTime(message.createdAt)}
                  {mine && message.readAt ? " · Seen" : ""}
                </span>
              </div>
            );
          })
        )}
      </div>

      <form
        className="border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {error && <p role="alert" className="mb-1.5 text-xs text-destructive">{error}</p>}
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            value={draft}
            maxLength={1000}
            aria-label="Reply"
            placeholder="Write a reply… (Enter to send, Shift+Enter for a new line)"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border bg-background px-3 py-2.5 text-sm [field-sizing:content]"
          />
          <button
            type="submit"
            aria-label="Send reply"
            disabled={!draft.trim() || sending}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground hover:bg-brand/85 disabled:opacity-40"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
          </button>
        </div>
      </form>
    </section>
  );
}
