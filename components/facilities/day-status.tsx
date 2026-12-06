// Lencana dan panel status hari (Available, Fully booked, Closed, Maintenance).
import { CalendarX2, CheckCircle2, Clock4, Wrench } from "lucide-react";

import type { Closure, DayStatus } from "@/lib/api/facilities";
import { cn } from "@/lib/utils";

export const DAY_STATUS: Record<DayStatus, { label: string; icon: typeof CheckCircle2; badge: string; panel: string }> = {
  AVAILABLE: {
    label: "Available",
    icon: CheckCircle2,
    badge: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
    panel: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
  },
  FULLY_BOOKED: {
    label: "Fully booked",
    icon: Clock4,
    badge: "bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-300",
    panel: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  },
  CLOSED: {
    label: "Closed",
    icon: CalendarX2,
    badge: "bg-red-500/15 text-red-700 ring-red-500/30 dark:text-red-300",
    panel: "border-red-500/30 bg-red-500/10 text-red-900 dark:text-red-200",
  },
  MAINTENANCE: {
    label: "Under maintenance",
    icon: Wrench,
    badge: "bg-orange-500/15 text-orange-800 ring-orange-500/30 dark:text-orange-300",
    panel: "border-orange-500/30 bg-orange-500/10 text-orange-900 dark:text-orange-200",
  },
};

/** Small pill: Available / Fully booked / Closed / Under maintenance. */
export function DayStatusBadge({ status, prefix, className }: { status: DayStatus; prefix?: string; className?: string }) {
  const style = DAY_STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", style.badge, className)}>
      <style.icon className="size-3.5" />
      {prefix ? `${prefix} ${style.label.toLowerCase()}` : style.label}
    </span>
  );
}

/** Why a day can't be booked, in a coloured box above the time slots. */
export function DayStatusPanel({ status, closure, freeHours }: { status: DayStatus; closure: Closure | null; freeHours: number }) {
  const style = DAY_STATUS[status];
  const text =
    status === "AVAILABLE"
      ? `${freeHours} free hour${freeHours === 1 ? "" : "s"} on this day.`
      : status === "FULLY_BOOKED"
        ? "Every slot on this day is taken. Try another date."
        : closure
          ? closure.note || (status === "MAINTENANCE" ? "The pitch is being worked on. Bookings open again after this." : "No bookings can be made on this day.")
          : "Today's opening hours are over. Pick another date.";
  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-2xl border p-4 text-sm", style.panel)}>
      <style.icon className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-semibold">
          {style.label}
          {closure ? ` · ${closure.title}` : ""}
        </p>
        <p className="mt-0.5 opacity-90">{text}</p>
      </div>
    </div>
  );
}
