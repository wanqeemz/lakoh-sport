"use client";
// HALAMAN PROFIL - NOTIFIKASI saya.

import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";

import { AccountPanel } from "@/components/account/account-shell";
import { NotificationRow, useNotifications } from "@/components/notifications/notification-bell";
import { Button } from "@/components/ui/button";
import { PushToggle } from "@/components/pwa/push-toggle";
import type { AppNotification } from "@/lib/api/notifications";

/** Profile > Notifications: order, design, payment and booking updates. */
export default function NotificationsPage() {
  const router = useRouter();
  const { items, unread, loaded, markRead } = useNotifications("customer", 50);

  // Buka pautan notifikasi.
  function open(item: AppNotification) {
    if (!item.readAt) markRead([item.id]);
    if (item.link) router.push(item.link);
  }

  return (
    <AccountPanel
      title="Notifications"
      description={unread ? `${unread} unread update${unread === 1 ? "" : "s"}` : "Updates about your orders, custom jerseys and bookings."}
      action={
        unread > 0 ? (
          <Button variant="outline" size="sm" onClick={() => markRead()}>
            <CheckCheck className="mr-1.5 size-4" /> Mark all as read
          </Button>
        ) : undefined
      }
    >
      <PushToggle audience="customer" className="mb-5" />

      {!loaded ? (
        <p role="status" className="py-10 text-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 inline size-4 animate-spin" />Loading notifications…
        </p>
      ) : items.length === 0 ? (
        <div className="py-12 text-center">
          <Bell className="mx-auto size-10 text-muted-foreground/50" />
          <p className="mt-3 font-medium">No notifications yet</p>
          <p className="mt-1 text-sm text-muted-foreground">We&apos;ll let you know here (and by email) when your orders and bookings move along.</p>
        </div>
      ) : (
        <ul className="-mx-2 space-y-1">
          {items.map((item) => (
            <li key={item.id}>
              <NotificationRow item={item} onOpen={open} />
            </li>
          ))}
        </ul>
      )}
    </AccountPanel>
  );
}
