// Notis hari padang ditutup.
import { CalendarX2, Wrench } from "lucide-react";

import { CLOSURE_KIND_LABEL, closureDates, type Closure } from "@/lib/api/facilities";
import { cn } from "@/lib/utils";

/** "Upcoming closures" box on the Facilities page: holidays, closures and maintenance in the booking window. */
export function ClosureNotice({ closures }: { closures: Closure[] }) {
  if (!closures.length) return null;
  return (
    <section aria-labelledby="closures-title" className="rounded-3xl border border-red-500/25 bg-red-500/[.06] p-5 sm:p-6">
      <h2 id="closures-title" className="flex items-center gap-2 font-heading text-xl font-bold uppercase">
        <CalendarX2 className="size-5 text-red-600 dark:text-red-400" /> Closed dates
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">No bookings can be made on these days.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {closures.map((closure) => {
          const maintenance = closure.kind === "MAINTENANCE";
          const Icon = maintenance ? Wrench : CalendarX2;
          return (
            <li key={closure.id} className="flex items-start gap-3 rounded-2xl border bg-card p-4">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  maintenance ? "bg-orange-500/15 text-orange-700 dark:text-orange-300" : "bg-red-500/15 text-red-700 dark:text-red-300"
                )}
              >
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{closure.title}</p>
                <p className="text-sm font-medium">{closureDates(closure)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {CLOSURE_KIND_LABEL[closure.kind]} · {closure.facilityName ?? "All Lakoh Sport services"}
                </p>
                {closure.note && <p className="mt-1 text-xs text-muted-foreground">{closure.note}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
