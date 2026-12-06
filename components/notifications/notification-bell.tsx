"use client";
// LOCENG NOTIFIKASI: bilangan belum dibaca, senarai notifikasi dan tanda dibaca.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Bell, CalendarCheck, CheckCheck, CheckCircle2, CreditCard, MessageCircle, Package, Palette, Star, Truck, XCircle } from "lucide-react";

import {
  getNotifications,
  markNotificationsRead,
  NOTIFICATIONS_REFRESH_EVENT,
  NotificationError,
  timeAgo,
  type AppNotification,
  type NotificationAudience,
} from "@/lib/api/notifications";
import { cn } from "@/lib/utils";
import { PushToggle } from "@/components/pwa/push-toggle";

// How often the bell asks for new notifications while the tab is visible.
const POLL_MS = 45_000;

const ICONS = { design: Palette, paid: CreditCard, shipped: Truck, done: CheckCircle2, cancelled: XCircle, booking: CalendarCheck, review: Star, order: Package, chat: MessageCircle };

function iconKey(type: string): keyof typeof ICONS {
  if (type.startsWith("CHAT_")) return "chat";
  if (type.startsWith("STAGE_") || type === "DESIGN_UPDATED") return "design";
  if (type === "PAYMENT_CONFIRMED" || type === "ORDER_PAID") return "paid";
  if (type === "ORDER_SHIPPED") return "shipped";
  if (type === "ORDER_COMPLETED" || type === "REVIEW_APPROVED") return "done";
  if (type === "ORDER_CANCELLED" || type === "REVIEW_REJECTED") return "cancelled";
  if (type.startsWith("BOOKING")) return "booking";
  if (type.includes("REVIEW")) return "review";
  return "order";
}

/** Latest notifications + unread count, refreshed on a timer, on focus and on demand. */
// Hook: muat notifikasi dan kemas kini secara berkala.
export function useNotifications(audience: NotificationAudience, limit = 15) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  const load = useCallback(
    (signal?: AbortSignal) =>
      getNotifications(audience, limit, signal)
        .then((result) => {
          setItems(result.data);
          setUnread(result.unread);
          setLoaded(true);
        })
        .catch((error) => {
          if (error instanceof NotificationError && error.status === 401) setSignedOut(true);
        }),
    [audience, limit]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const refresh = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = window.setInterval(refresh, POLL_MS);
    window.addEventListener("focus", refresh);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, refresh);
    };
  }, [load]);

  const markRead = useCallback(
    async (ids?: number[]) => {
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => (!ids || ids.includes(item.id) ? { ...item, readAt: item.readAt ?? now } : item)));
      setUnread((count) => (ids ? Math.max(0, count - ids.length) : 0));
      try {
        setUnread(await markNotificationsRead(audience, ids));
      } catch {
        load();
      }
    },
    [audience, load]
  );

  return { items, unread, loaded, signedOut, markRead, reload: load };
}

/** One row in the bell menu or the notifications page. */
// Satu baris notifikasi.
export function NotificationRow({ item, onOpen, compact }: { item: AppNotification; onOpen: (item: AppNotification) => void; compact?: boolean }) {
  const Icon = ICONS[iconKey(item.type)];
  const unread = !item.readAt;
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
        unread && "bg-brand/10 dark:bg-brand/[.07]"
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
          unread ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm leading-snug", unread ? "font-semibold" : "font-medium")}>{item.title}</span>
        <span className={cn("mt-0.5 block text-xs text-muted-foreground", compact && "line-clamp-2")}>{item.body}</span>
        <span className="mt-1 block text-[11px] text-muted-foreground/80">{timeAgo(item.createdAt)}</span>
      </span>
      {unread && <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-strong" />}
    </button>
  );
}

/**
 * Bell with an unread badge. Customers see it in the store header, office users
 * in the office header. `className` styles the trigger for each header.
 */
// Komponen loceng (pelanggan atau admin).
export function NotificationBell({ audience, className, allHref }: { audience: NotificationAudience; className?: string; allHref?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { items, unread, loaded, signedOut, markRead, reload } = useNotifications(audience);

  if (signedOut) return null;

  function openItem(item: AppNotification) {
    if (!item.readAt) markRead([item.id]);
    setOpen(false);
    if (item.link) router.push(item.link);
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) reload();
      }}
    >
      <Popover.Trigger
        aria-label={unread ? `Notifications (${unread} unread)` : "Notifications"}
        title="Notifications"
        className={cn(
          "relative inline-flex size-9 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-brand-foreground ring-2 ring-background">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" collisionPadding={12} className="z-[60]">
          <Popover.Popup className="flex max-h-[min(32rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl outline-none">
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <Popover.Title className="font-heading text-base font-bold uppercase tracking-wide">Notifications</Popover.Title>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => markRead()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <CheckCheck className="size-3.5" /> Mark all read
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {!loaded ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">Loading…</p>
              ) : items.length === 0 ? (
                <div className="px-3 py-10 text-center">
                  <Bell className="mx-auto size-8 text-muted-foreground/50" />
                  <p className="mt-2 text-sm font-medium">No notifications yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {audience === "admin" ? "New orders, payments and reviews will show here." : "Order and booking updates will show here."}
                  </p>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {items.map((item) => (
                    <li key={item.id}>
                      <NotificationRow item={item} onOpen={openItem} compact />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <PushToggle audience={audience} variant="prompt" />
            {allHref && (
              <Link
                href={allHref}
                onClick={() => setOpen(false)}
                className="border-t px-4 py-2.5 text-center text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                View all notifications
              </Link>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
