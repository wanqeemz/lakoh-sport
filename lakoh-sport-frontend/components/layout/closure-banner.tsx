"use client";
// Banner pengumuman hari tutup di bahagian atas laman web.

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarX2, X } from "lucide-react";

import { closureDates, facilityRequest, malaysiaDate, type Closure } from "@/lib/api/facilities";

const DISMISSED_KEY = "lakoh-dismissed-closures";
// Company closures this many days away (or nearer) are announced.
const NOTICE_DAYS = 7;

function readDismissed(): number[] {
  try {
    const value = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id) => typeof id === "number") : [];
  } catch {
    return [];
  }
}

/**
 * Thin bar above the store header when all of Lakoh Sport is closed now or
 * soon (public holiday or company closure). Each notice can be dismissed.
 */
// Komponen banner (boleh ditutup oleh pengguna).
export function ClosureBanner() {
  const [notice, setNotice] = useState<Closure | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    facilityRequest<{ data: Closure[] }>(`/facilities/closures?days=${NOTICE_DAYS}`, { signal: controller.signal })
      .then((result) => {
        const dismissed = readDismissed();
        setNotice(result.data.find((closure) => closure.facilityId === null && !dismissed.includes(closure.id)) ?? null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!notice) return null;
  const now = malaysiaDate();
  const current = notice.startDate <= now;

  function dismiss() {
    if (!notice) return;
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify([...readDismissed(), notice.id].slice(-20)));
    } catch {
      // Storage blocked: it just comes back next visit.
    }
    setNotice(null);
  }

  return (
    <div role="status" className="relative z-[51] bg-brand text-brand-foreground">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-sm lg:px-8">
        <CalendarX2 className="size-4 shrink-0" />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">
            {current ? "Closed now" : "Upcoming closure"}: {notice.title}
          </span>{" "}
          <span className="opacity-80">
            ({closureDates(notice)}){notice.note ? ` · ${notice.note}` : ""}
          </span>{" "}
          <Link href="/facilities#pitches" className="whitespace-nowrap font-medium underline underline-offset-4">
            See dates
          </Link>
        </p>
        <button type="button" onClick={dismiss} aria-label="Dismiss notice" className="rounded-md p-1 hover:bg-black/10">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
