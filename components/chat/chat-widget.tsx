"use client";
// WIDGET CHAT PELANGGAN: butang chat terapung, senarai perbualan, perbualan baru dan mesej.

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, History, Loader2, MessageCircle, MessageSquarePlus, Phone, X } from "lucide-react";

import { useStoredCustomer } from "@/components/account/account-shell";
import { authLinks } from "@/components/auth/login-prompt";
import { ChatComposer, DaySeparator, MessageAttachment, dayLabel, useStickToBottom } from "@/components/chat/chat-parts";
import {
  ChatError,
  chatTime,
  closeMyThread,
  getChatSettings,
  getMyChatUnread,
  getMyThread,
  getMyThreads,
  markMyThreadRead,
  OPEN_CHAT_EVENT,
  sendMyMessage,
  startMyThread,
  whatsappLink,
  type ChatMessage,
  type ChatSettings,
  type ChatThread,
} from "@/lib/api/chat";
import { cn } from "@/lib/utils";

// While open, new replies show within a few seconds; closed, the badge updates every half minute.
const THREAD_POLL_MS = 5_000;
const LIST_POLL_MS = 15_000;
const CLOSED_POLL_MS = 30_000;
const ONLINE_POLL_MS = 60_000;

const TOPICS = ["Order", "Custom jersey", "Pitch booking", "Payment", "Other"];

type View = { kind: "auto" } | { kind: "list" } | { kind: "new" } | { kind: "thread"; id: number };

function hasToken() {
  try {
    return Boolean(localStorage.getItem("customerToken"));
  } catch {
    return false;
  }
}

const threadTitle = (thread: Pick<ChatThread, "id" | "subject">) => thread.subject || `Conversation #${thread.id}`;

/**
 * Floating "Chat with us" button and chat box for the store. Signed-in
 * customers talk to the office here: several conversations, each with its
 * history, photos and files. Guests see Log in / Sign up. Anyone can continue
 * on WhatsApp.
 */
// Komponen utama widget chat.
export function ChatWidget() {
  const pathname = usePathname();
  const search = useSearchParams();
  const customer = useStoredCustomer();
  const signedIn = Boolean(customer.email || customer.name);

  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [unread, setUnread] = useState(0);
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [view, setView] = useState<View>({ kind: "auto" });
  const [error, setError] = useState("");

  // Another customer signed in on this browser: forget the previous conversations.
  const who = customer.email ?? "";
  const [owner, setOwner] = useState(who);
  if (owner !== who) {
    setOwner(who);
    setThreads(null);
    setUnread(0);
    setView({ kind: "auto" });
    setOpen(false);
  }

  // Settings and whether the office is online: on load, when the box opens, then every minute while open.
  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      if (document.visibilityState === "visible") getChatSettings(controller.signal).then(setSettings).catch(() => {});
    };
    load();
    const timer = open ? window.setInterval(load, ONLINE_POLL_MS) : undefined;
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [open]);

  // ?chat=open or ?chat=<conversation id> (links in notifications) and openChat() from other buttons.
  useEffect(() => {
    const param = search.get("chat");
    if (!param) return;
    const id = Number(param);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the URL once
    setOpen(true);
    if (Number.isSafeInteger(id) && id > 0) setView({ kind: "thread", id });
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

  const loadThreads = useCallback(
    () =>
      getMyThreads()
        .then((data) => {
          setThreads(data);
          setUnread(data.reduce((sum, thread) => sum + thread.unread, 0));
          setError("");
          return data;
        })
        .catch((err) => {
          setError(err instanceof ChatError ? err.message : "Unable to load your conversations.");
          return null;
        }),
    []
  );

  // Open: load the conversations; first time, go straight to the latest open one.
  useEffect(() => {
    if (!open || !signedIn || !hasToken()) return;
    let active = true;
    void loadThreads().then((data) => {
      if (!active || !data) return;
      setView((current) => {
        if (current.kind !== "auto") return current;
        const latestOpen = data.find((thread) => thread.status === "OPEN");
        return latestOpen ? { kind: "thread", id: latestOpen.id } : data.length ? { kind: "list" } : { kind: "new" };
      });
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadThreads();
    }, LIST_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, signedIn, loadThreads]);

  const whatsapp = settings?.whatsappNumber
    ? whatsappLink(settings.whatsappNumber, `Hi Lakoh Sport${customer.name ? `, I'm ${customer.name}` : ""}. `)
    : null;
  // The designer has its own bar at the bottom on phones: sit above it there.
  const raised = pathname.startsWith("/jersey-designer");
  const current = view.kind === "thread" ? threads?.find((thread) => thread.id === view.id) : undefined;
  const canGoBack = signedIn && (view.kind === "thread" || (view.kind === "new" && Boolean(threads?.length)));
  const openCount = threads?.filter((thread) => thread.status === "OPEN").length ?? 0;

  return (
    <>
      {open && (
        <section
          role="dialog"
          // Floating panel, not modal: the page behind keeps scrolling.
          aria-modal="false"
          aria-label="Chat with Lakoh Sport"
          className={cn(
            "fixed right-3 z-50 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:right-5",
            raised ? "bottom-40 h-[min(36rem,calc(100dvh-12rem))] lg:bottom-24" : "bottom-24 h-[min(36rem,calc(100dvh-8rem))]"
          )}
        >
          {/* Header */}
          <header className="bg-stadium flex items-center gap-3 px-3 py-3">
            {canGoBack && (
              <button
                type="button"
                aria-label="All conversations"
                onClick={() => setView({ kind: "list" })}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-white/10 hover:text-ink-foreground"
              >
                <ArrowLeft className="size-5" />
              </button>
            )}
            {/* The office's profile picture: the Lakoh runner, white on dark with a lime ring. */}
            <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-ink ring-2 ring-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/chat-avatar.png" alt="Lakoh Sport" className="size-6 object-contain" />
              {/* Green only while someone has the office open; grey when away. */}
              <span
                title={settings?.online ? "Online now" : "Away"}
                className={cn("absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-ink", settings?.online ? "bg-emerald-400" : "bg-slate-400")}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-lg font-bold uppercase leading-tight">Lakoh Sport</p>
              <p className="truncate text-xs text-ink-muted">
                {current
                  ? `${threadTitle(current)} · ${settings?.online ? "Online" : "Away"}`
                  : settings?.online
                    ? "Online now · we'll reply shortly"
                    : `Away · replies ${settings?.replyHours ?? "during opening hours"}`}
              </p>
            </div>
            {signedIn && view.kind !== "list" && view.kind !== "new" && (
              <button
                type="button"
                aria-label="All conversations"
                title="All conversations"
                onClick={() => setView({ kind: "list" })}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-white/10 hover:text-ink-foreground"
              >
                <History className="size-5" />
              </button>
            )}
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-ink-muted hover:bg-white/10 hover:text-ink-foreground">
              <X className="size-5" />
            </button>
          </header>

          {whatsapp && (view.kind === "list" || view.kind === "new" || !signedIn) && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 border-b bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
            >
              <Phone className="size-3.5" /> Prefer WhatsApp? Continue there
            </a>
          )}

          {!signedIn ? (
            <GuestPanel welcome={settings?.welcome} redirect={`${pathname}?chat=open`} />
          ) : error && !threads ? (
            <p role="alert" className="m-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>
          ) : view.kind === "auto" || threads === null ? (
            <p className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading your conversations…
            </p>
          ) : view.kind === "list" ? (
            <ThreadList threads={threads} openCount={openCount} onOpen={(id) => setView({ kind: "thread", id })} onNew={() => setView({ kind: "new" })} />
          ) : view.kind === "new" ? (
            <NewConversation
              welcome={settings?.welcome}
              tooMany={openCount >= 5}
              onCreated={(thread) => {
                setThreads((list) => [thread, ...(list ?? []).filter((item) => item.id !== thread.id)]);
                setView({ kind: "thread", id: thread.id });
              }}
            />
          ) : (
            <ThreadView
              key={view.id}
              id={view.id}
              welcome={settings?.welcome}
              onChanged={loadThreads}
              onNew={() => setView({ kind: "new" })}
            />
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

// Paparan untuk pelawat yang belum log masuk.
function GuestPanel({ welcome, redirect }: { welcome?: string; redirect: string }) {
  const links = authLinks(redirect);
  return (
    <>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 px-3 py-4">
        <Bubble mine={false} name="Lakoh Sport">
          {welcome ?? "Hi! How can we help?"}
        </Bubble>
      </div>
      <div className="space-y-2 border-t bg-card p-3 text-center">
        <p className="text-sm text-muted-foreground">Log in or sign up to chat with our team. Your conversations, photos and files stay in your account.</p>
        <div className="grid grid-cols-2 gap-2">
          <Link href={links.login} className="inline-flex h-10 items-center justify-center rounded-xl bg-brand text-sm font-semibold text-brand-foreground hover:bg-brand/85">
            Log in
          </Link>
          <Link href={links.register} className="inline-flex h-10 items-center justify-center rounded-xl border text-sm font-semibold hover:bg-muted">
            Sign up
          </Link>
        </div>
      </div>
    </>
  );
}

/** Every conversation: open ones first, then the history. */
// Senarai perbualan pelanggan.
function ThreadList({ threads, openCount, onOpen, onNew }: { threads: ChatThread[]; openCount: number; onOpen: (id: number) => void; onNew: () => void }) {
  const openThreads = threads.filter((thread) => thread.status === "OPEN");
  const previous = threads.filter((thread) => thread.status === "CLOSED");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30">
      <div className="p-3">
        <button
          type="button"
          onClick={onNew}
          disabled={openCount >= 5}
          className="flex w-full items-center gap-3 rounded-xl bg-brand px-3 py-3 text-left text-brand-foreground transition-opacity hover:bg-brand/85 disabled:opacity-50"
        >
          <MessageSquarePlus className="size-5 shrink-0" />
          <span className="flex-1">
            <span className="block text-sm font-semibold">Start a new conversation</span>
            <span className="block text-xs opacity-80">{openCount >= 5 ? "End one of your open chats first" : "Ask about an order, a custom kit or a booking"}</span>
          </span>
        </button>
      </div>
      {!threads.length && <p className="px-4 py-6 text-center text-sm text-muted-foreground">No conversations yet.</p>}
      {[
        { label: "Open", items: openThreads },
        { label: "Previous conversations", items: previous },
      ].map(
        (group) =>
          group.items.length > 0 && (
            <div key={group.label} className="pb-2">
              <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>
              <ul>
                {group.items.map((thread) => (
                  <li key={thread.id}>
                    <button type="button" onClick={() => onOpen(thread.id)} className="flex w-full items-center gap-3 border-b bg-card px-4 py-3 text-left transition-colors hover:bg-muted/60">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate text-sm", thread.unread ? "font-bold" : "font-medium")}>{threadTitle(thread)}</span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">{chatTime(thread.lastMessageAt)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span className={cn("line-clamp-1 flex-1 text-xs", thread.unread ? "text-foreground" : "text-muted-foreground")}>
                            {thread.lastMessage ? `${thread.lastMessage.sender === "CUSTOMER" ? "You: " : ""}${thread.lastMessage.body}` : "No messages yet"}
                          </span>
                          {thread.unread > 0 && <span className="rounded-full bg-brand px-1.5 py-px text-[11px] font-bold text-brand-foreground">{thread.unread}</span>}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
      )}
    </div>
  );
}

/** Pick a topic and write the first message; the conversation starts when it's sent. */
// Mulakan perbualan baru.
function NewConversation({ welcome, tooMany, onCreated }: { welcome?: string; tooMany: boolean; onCreated: (thread: ChatThread) => void }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    if (sending || tooMany) return;
    setSending(true);
    setError("");
    try {
      const body = draft.trim();
      const thread = await startMyThread({ subject: topic ?? undefined, body: file ? undefined : body });
      if (file) await sendMyMessage(thread.id, body, file);
      onCreated(thread);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 px-3 py-4">
        <Bubble mine={false} name="Lakoh Sport">
          {welcome ?? "Hi! How can we help?"}
        </Bubble>
        <div className="pl-9">
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">What is it about? (optional)</p>
          <div className="flex flex-wrap gap-1.5">
            {TOPICS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={topic === item}
                onClick={() => setTopic((current) => (current === item ? null : item))}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  topic === item ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:border-brand/60"
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t bg-card p-2.5">
        {(error || tooMany) && <p role="alert" className="mb-1.5 px-1 text-xs text-destructive">{tooMany ? "You have 5 open conversations. End one before starting another." : error}</p>}
        <ChatComposer value={draft} onChange={setDraft} file={file} onFile={setFile} onSend={() => void send()} sending={sending} placeholder="Type your message…" autoFocus />
      </div>
    </>
  );
}

/** One conversation: messages (with day separators), composer, end chat. */
// Satu perbualan: mesej, hantar mesej, tamatkan chat.
function ThreadView({ id, welcome, onChanged, onNew }: { id: number; welcome?: string; onChanged: () => void; onNew: () => void }) {
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<number | undefined>(undefined);
  const scroll = useStickToBottom(listRef);

  useEffect(() => {
    let active = true;
    const load = (after?: number) =>
      getMyThread(id, after)
        .then((data) => {
          if (!active) return;
          setThread(data.thread);
          if (data.messages.length) {
            setMessages((current) => (after ? [...current, ...data.messages.filter((m) => !current.some((old) => old.id === m.id))] : data.messages));
            lastId.current = data.messages.at(-1)?.id ?? lastId.current;
          }
          if (data.thread.unread) {
            markMyThreadRead(id)
              .then(onChanged)
              .catch(() => {});
          }
        })
        .catch((err) => active && setError(err instanceof Error ? err.message : "Unable to load the conversation."));
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(lastId.current);
    }, THREAD_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, onChanged]);

  // Keep the newest message in view.
  const { toBottom } = scroll;
  useEffect(() => {
    toBottom();
  }, [messages.length, thread?.status, toBottom]);

  async function send() {
    const body = draft.trim();
    if ((!body && !file) || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await sendMyMessage(id, body, file);
      setMessages((current) => [...current, message]);
      lastId.current = message.id;
      setDraft("");
      setFile(null);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  async function endChat() {
    try {
      setThread(await closeMyThread(id));
      setConfirmEnd(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to end the chat.");
    }
  }

  const closed = thread?.status === "CLOSED";

  return (
    <>
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 px-3 py-4">
        <Bubble mine={false} name="Lakoh Sport">
          {welcome ?? "Hi! How can we help?"}
        </Bubble>
        {!thread && !error && (
          <p className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Loading messages…
          </p>
        )}
        {messages.map((message, index) => {
          const day = dayLabel(message.createdAt);
          const showDay = index === 0 || dayLabel(messages[index - 1].createdAt) !== day;
          const mine = message.sender === "CUSTOMER";
          return (
            <Fragment key={message.id}>
              {showDay && <DaySeparator label={day} />}
              <Bubble mine={mine} name={mine ? undefined : message.adminName ?? "Lakoh Sport"} time={message.createdAt} seen={mine && Boolean(message.readAt)} attachment={message} onMediaLoad={scroll.onMediaLoad}>
                {message.body}
              </Bubble>
            </Fragment>
          );
        })}
        {!closed && messages.length > 0 && messages.at(-1)?.sender === "CUSTOMER" && !messages.at(-1)?.readAt && (
          <p className="pt-1 text-center text-[11px] text-muted-foreground">We&apos;ll reply here. You&apos;ll also see it in your notifications.</p>
        )}
        {closed && <DaySeparator label="This conversation was closed" />}
      </div>

      {closed ? (
        <div className="space-y-2 border-t bg-card p-3 text-center">
          <p className="text-sm text-muted-foreground">This conversation is closed. Its messages stay here for you.</p>
          <button type="button" onClick={onNew} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-brand-foreground hover:bg-brand/85">
            <MessageSquarePlus className="size-4" /> Start a new conversation
          </button>
        </div>
      ) : (
        <div className="border-t bg-card p-2.5">
          {error && <p role="alert" className="mb-1.5 px-1 text-xs text-destructive">{error}</p>}
          <ChatComposer value={draft} onChange={setDraft} file={file} onFile={setFile} onSend={() => void send()} sending={sending} placeholder="Type a message…" autoFocus />
          <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
            <span>Photos and files up to 10 MB</span>
            {confirmEnd ? (
              <span className="flex items-center gap-2">
                End this chat?
                <button type="button" onClick={() => void endChat()} className="font-semibold text-destructive hover:underline">
                  Yes, end
                </button>
                <button type="button" onClick={() => setConfirmEnd(false)} className="font-semibold hover:underline">
                  No
                </button>
              </span>
            ) : (
              thread && (
                <button type="button" onClick={() => setConfirmEnd(true)} className="font-medium hover:text-foreground hover:underline">
                  End chat
                </button>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Bubble({
  mine,
  name,
  time,
  seen,
  attachment,
  onMediaLoad,
  children,
}: {
  mine: boolean;
  name?: string;
  time?: string;
  seen?: boolean;
  attachment?: Pick<ChatMessage, "attachment">;
  onMediaLoad?: () => void;
  children: React.ReactNode;
}) {
  const file = attachment?.attachment;
  const hasText = Boolean(children);
  const body = (
    <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
      {name && <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">{name}</span>}
      <div
        className={cn(
          "max-w-full space-y-1.5 whitespace-pre-line break-words rounded-2xl text-sm leading-relaxed",
          file && file.type.startsWith("image/") ? "p-1" : "px-3 py-2",
          mine ? "rounded-br-md bg-brand text-brand-foreground" : "rounded-bl-md border bg-card"
        )}
      >
        {file && <MessageAttachment attachment={file} mine={mine} onLoad={onMediaLoad} />}
        {hasText && <p className={cn(file && file.type.startsWith("image/") && "px-2 pb-1")}>{children}</p>}
      </div>
      {time && (
        <span className="mt-0.5 px-1 text-[10px] text-muted-foreground">
          {chatTime(time)}
          {seen ? " · Seen" : ""}
        </span>
      )}
    </div>
  );
  if (mine) return <div className="ml-auto flex max-w-[85%] justify-end">{body}</div>;
  // The office's messages carry its profile picture, as in the header.
  return (
    <div className="flex max-w-[85%] items-start gap-2">
      <span className="mt-4 flex size-7 shrink-0 items-center justify-center rounded-full bg-ink ring-1 ring-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/chat-avatar.png" alt="" className="size-4 object-contain" />
      </span>
      {body}
    </div>
  );
}
