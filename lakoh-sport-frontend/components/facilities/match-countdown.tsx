"use client";
// KIRAAN MASA ke perlawanan (contoh: 'Starts in 2h 15m' / 'Live').

import { useEffect, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";

import { cn } from "@/lib/utils";

const MYT = "Asia/Kuala_Lumpur";

/** "Sat, 28 Nov 2026 · 8:00 PM – 10:00 PM" (Malaysia time). */
export function matchWhen(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  const date = start.toLocaleDateString("en-MY", { timeZone: MYT, weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const time = (value: Date) => value.toLocaleTimeString("en-MY", { timeZone: MYT, hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} · ${time(start)} – ${time(new Date(endsAt))}`;
}

/** The current time, updated every second (null until the page has loaded, so server and browser agree). */
// Hook: masa semasa yang dikemas kini setiap saat.
export function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);
  return now;
}

export function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}

/** "2d 4h 12m" style (for short labels). */
export function shortLeft(ms: number) {
  const { days, hours, minutes } = parts(ms);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

/**
 * Time left until a game: a live countdown (days, hours, minutes, seconds) before
 * kick-off, "Live now" while it is on, then "Full time". Shows the date and time too.
 * `compact` is a one-line version for lists.
 */
// Komponen kiraan masa.
export function MatchCountdown({ startsAt, endsAt, compact = false, className }: { startsAt: string; endsAt: string; compact?: boolean; className?: string }) {
  const now = useNow();
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  const state = now === null ? "loading" : now < start ? "upcoming" : now < end ? "live" : "finished";

  if (compact) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", className)}>
        {state === "live" ? (
          <>
            <span className="size-2 animate-pulse rounded-full bg-red-500" /> Live now · ends in {shortLeft(end - (now ?? 0))}
          </>
        ) : state === "finished" ? (
          <span className="text-muted-foreground">Full time</span>
        ) : (
          <>
            <Clock className="size-3.5 text-brand-strong" />
            {state === "loading" ? "…" : `Kick-off in ${shortLeft(start - (now ?? 0))}`}
          </>
        )}
      </span>
    );
  }

  const left = parts(start - (now ?? start));
  const units: [number, string][] = [
    [left.days, "Days"],
    [left.hours, "Hrs"],
    [left.minutes, "Min"],
    [left.seconds, "Sec"],
  ];

  return (
    <div className={cn("space-y-2", className)}>
      {state === "live" ? (
        <p className="flex items-center gap-2 font-heading text-xl font-bold uppercase text-red-500">
          <span className="size-2.5 animate-pulse rounded-full bg-red-500" /> Live now
          <span className="font-sans text-xs font-medium normal-case text-muted-foreground">ends in {shortLeft(end - (now ?? 0))}</span>
        </p>
      ) : state === "finished" ? (
        <p className="font-heading text-xl font-bold uppercase text-muted-foreground">Full time</p>
      ) : (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Kick-off in</p>
          <div className="flex gap-1.5" role="timer" aria-live="off">
            {units.map(([value, label]) => (
              <span key={label} className="flex min-w-12 flex-col items-center rounded-lg bg-ink px-2 py-1.5 text-ink-foreground">
                <span className="font-heading text-xl font-bold leading-none tabular-nums">{state === "loading" ? "--" : String(value).padStart(2, "0")}</span>
                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-muted">{label}</span>
              </span>
            ))}
          </div>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarDays className="size-3.5" /> {matchWhen(startsAt, endsAt)}
      </p>
    </div>
  );
}
