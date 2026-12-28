"use client";
// OFFICE - CHAT: senarai perbualan pelanggan dan ruang balas mesej.

import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, Mail, MessagesSquare, Phone, RotateCcw, Search } from "lucide-react";

import { Card } from "@/components/ui/card";
import { useAdminRole } from "@/components/auth/admin-guard";
import { CustomerAvatar } from "@/components/account/account-shell";
import { ChatComposer, DaySeparator, MessageAttachment, dayLabel, useStickToBottom } from "@/components/chat/chat-parts";
import {
  chatTime,
  getChatThread,
  getChatThreads,
  markChatThreadRead,
  sendChatReply,
  setChatThreadStatus,
  whatsappLink,
  type ChatMessage,
  type ChatThreadStatus,
  type ChatThreadSummary,
} from "@/lib/api/chat";
import { refreshNotifications } from "@/lib/api/notifications";
import { cn } from "@/lib/utils";

const LIST_POLL_MS = 10_000;
const THREAD_POLL_MS = 5_000;

const FILTERS: { value: ChatThreadStatus | ""; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
  { value: "", label: "All" },
];

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <Inbox />
    </Suspense>
  );
}

const threadTitle = (thread: { id: number; subject: string | null }) => thread.subject || `Conversation #${thread.id}`;

/** Office > Messages: every conversation (open / closed), newest first, and the reply box. */
// Peti masuk: senarai perbualan (dimuat semula secara berkala).
function Inbox() {
  const router = useRouter();
  const search = useSearchParams();
  const selectedId = Number(search.get("thread")) || null;
  const customerParam = Number(search.get("customer")) || null;

  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ChatThreadStatus | "">("OPEN");

  const loadThreads = useCallback(
    () =>
      getChatThreads(query, status)
        .then((data) => {
          setThreads(data);
          setLoaded(true);
          setError("");
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Unable to load conversations")),
    [query, status]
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

  // Older notifications link to ?customer=id: open that customer's latest conversation.
  useEffect(() => {
    if (!customerParam || selectedId) return;
    getChatThreads("", "")
      .then((all) => {
        const match = all.find((thread) => thread.customer.id === customerParam);
        if (match) router.replace(`/office/chat?thread=${match.id}`);
      })
      .catch(() => {});
  }, [customerParam, selectedId, router]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold uppercase">
          <MessagesSquare className="size-6" /> Messages
        </h1>
        <p className="text-sm text-muted-foreground">Chats from the store&apos;s &quot;Chat with us&quot; button. Customers see your first name on replies. Close a conversation when it&apos;s done; it stays in the customer&apos;s history.</p>
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <Card className="grid h-[calc(100dvh-13rem)] min-h-[30rem] grid-cols-1 gap-0 overflow-hidden p-0 md:grid-cols-[340px_minmax(0,1fr)]">
        {/* Conversation list */}
        <aside className={cn("flex min-h-0 flex-col border-r", selectedId && "hidden md:flex")}>
          <div className="space-y-2 border-b p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email or topic"
                aria-label="Search conversations"
                className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm"
              />
            </label>
            <div role="tablist" className="grid grid-cols-3 rounded-lg border bg-muted/40 p-0.5 text-xs font-semibold">
              {FILTERS.map((filter) => (
                <button
                  key={filter.label}
                  type="button"
                  role="tab"
                  aria-selected={status === filter.value}
                  onClick={() => {
                    setStatus(filter.value);
                    setLoaded(false);
                  }}
                  className={cn("rounded-md py-1.5", status === filter.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {!loaded ? (
              <li className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </li>
            ) : threads.length === 0 ? (
              <li className="p-6 text-center text-sm text-muted-foreground">{query ? "No matches." : status === "OPEN" ? "No open conversations." : "No conversations."}</li>
            ) : (
              threads.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/office/chat?thread=${thread.id}`}
                    className={cn("flex gap-3 border-b px-3 py-3 transition-colors hover:bg-muted/60", thread.id === selectedId && "bg-muted")}
                  >
                    <CustomerAvatar name={thread.customer.name} avatarUrl={thread.customer.avatarUrl} className="size-10 shrink-0 text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-sm", thread.unread ? "font-bold" : "font-medium")}>{thread.customer.name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{chatTime(thread.lastMessageAt)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="truncate">{threadTitle(thread)}</span>
                        {thread.status === "CLOSED" && <span className="shrink-0 rounded-full bg-muted px-1.5 py-px font-semibold">Closed</span>}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn("line-clamp-1 flex-1 text-xs", thread.unread ? "text-foreground" : "text-muted-foreground")}>
                          {thread.lastMessage?.sender === "ADMIN" && "You: "}
                          {thread.lastMessage?.body ?? "No messages yet"}
                        </span>
                        {thread.unread > 0 && <span className="rounded-full bg-brand px-1.5 py-px text-[11px] font-bold text-brand-foreground">{thread.unread}</span>}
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
          <Conversation key={selectedId} threadId={selectedId} onChanged={loadThreads} />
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

type Others = Awaited<ReturnType<typeof getChatThread>>["others"];

// Satu perbualan: mesej, hantar balasan dan buka/tutup perbualan.
function Conversation({ threadId, onChanged }: { threadId: number; onChanged: () => void }) {
  // Customer accounts are for Admins only.
  const canOpenCustomer = useAdminRole() === "ADMIN";
  const [thread, setThread] = useState<ChatThreadSummary | null>(null);
  const [others, setOthers] = useState<Others>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<number | undefined>(undefined);
  const scroll = useStickToBottom(listRef);

  useEffect(() => {
    let active = true;
    const load = (after?: number) =>
      getChatThread(threadId, after)
        .then((data) => {
          if (!active) return;
          setThread(data.thread);
          setOthers(data.others);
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

  const { toBottom } = scroll;
  useEffect(() => {
    toBottom();
  }, [messages.length, toBottom]);

  // Hantar balasan admin.
  async function send() {
    const body = draft.trim();
    if ((!body && !file) || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await sendChatReply(threadId, body, file);
      setMessages((current) => [...current, message]);
      lastId.current = message.id;
      setDraft("");
      setFile(null);
      // A reply reopens a closed conversation.
      setThread((current) => (current ? { ...current, status: "OPEN", closedAt: null } : current));
      onChanged();
      refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send the reply");
    } finally {
      setSending(false);
    }
  }

  // Buka atau tutup perbualan.
  async function toggleStatus() {
    if (!thread || updating) return;
    setUpdating(true);
    setError("");
    try {
      setThread(await setChatThreadStatus(threadId, thread.status === "OPEN" ? "CLOSED" : "OPEN"));
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the conversation");
    } finally {
      setUpdating(false);
    }
  }

  const customer = thread?.customer ?? null;
  const phone = customer?.phone?.replace(/\D/g, "");
  const whatsappNumber = phone ? (phone.startsWith("0") ? `6${phone}` : phone) : null;
  const closed = thread?.status === "CLOSED";

  return (
    <section className="flex min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/office/chat" aria-label="Back to conversations" className="rounded-md p-1 hover:bg-muted md:hidden">
          <ArrowLeft className="size-5" />
        </Link>
        {customer && <CustomerAvatar name={customer.name} avatarUrl={customer.avatarUrl} className="size-9 text-xs" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {customer?.name ?? "Customer"}
            {thread && <span className="font-normal text-muted-foreground"> · {threadTitle(thread)}</span>}
          </p>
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
        {thread && (
          <button
            type="button"
            onClick={() => void toggleStatus()}
            disabled={updating}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            {updating ? <Loader2 className="size-3.5 animate-spin" /> : closed ? <RotateCcw className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
            {closed ? "Reopen" : "Close"}
          </button>
        )}
        {whatsappNumber && (
          <a
            href={whatsappLink(whatsappNumber, `Hi ${customer?.name ?? ""}, this is Lakoh Sport. `)}
            target="_blank"
            rel="noreferrer"
            className="hidden shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted lg:inline-flex"
          >
            WhatsApp
          </a>
        )}
        {customer && canOpenCustomer && (
          <Link href={`/office/customers/${customer.id}`} className="hidden shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted sm:inline-flex">
            Customer
          </Link>
        )}
      </header>

      {others.length > 0 && (
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b bg-muted/20 px-4 py-2 text-xs">
          <span className="shrink-0 font-medium text-muted-foreground">Other conversations:</span>
          {others.map((other) => (
            <Link key={other.id} href={`/office/chat?thread=${other.id}`} className="shrink-0 rounded-full border bg-background px-2.5 py-1 hover:bg-muted">
              {threadTitle(other)} · {other.status === "OPEN" ? "Open" : "Closed"}
            </Link>
          ))}
        </div>
      )}

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 p-4">
        {!loaded ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No messages yet.</p>
        ) : (
          messages.map((message, index) => {
            const mine = message.sender === "ADMIN";
            const day = dayLabel(message.createdAt);
            const showDay = index === 0 || dayLabel(messages[index - 1].createdAt) !== day;
            const image = message.attachment?.type.startsWith("image/");
            return (
              <Fragment key={message.id}>
                {showDay && <DaySeparator label={day} />}
                <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                  <div
                    className={cn(
                      "max-w-[75%] space-y-1.5 whitespace-pre-line break-words rounded-2xl text-sm",
                      image ? "p-1" : "px-3 py-2",
                      mine ? "rounded-br-md bg-brand text-brand-foreground" : "rounded-bl-md border bg-card"
                    )}
                  >
                    {message.attachment && <MessageAttachment attachment={message.attachment} mine={mine} onLoad={scroll.onMediaLoad} />}
                    {message.body && <p className={cn(image && "px-2 pb-1")}>{message.body}</p>}
                  </div>
                  <span className="mt-0.5 px-1 text-[10px] text-muted-foreground">
                    {mine && message.adminName ? `${message.adminName} · ` : ""}
                    {chatTime(message.createdAt)}
                    {mine && message.readAt ? " · Seen" : ""}
                  </span>
                </div>
              </Fragment>
            );
          })
        )}
        {closed && <DaySeparator label="Closed — replying reopens it" />}
      </div>

      <div className="border-t p-3">
        {error && <p role="alert" className="mb-1.5 text-xs text-destructive">{error}</p>}
        <ChatComposer
          value={draft}
          onChange={setDraft}
          file={file}
          onFile={setFile}
          onSend={() => void send()}
          sending={sending}
          placeholder="Write a reply… (Enter to send, Shift+Enter for a new line)"
        />
      </div>
    </section>
  );
}
