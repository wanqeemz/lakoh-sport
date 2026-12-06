// Penunjuk langkah: Cart -> Checkout -> Payment.
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = ["Cart", "Checkout", "Payment"];

/** Cart > Checkout > Payment, shown on the dark page headers. `current` is 0-based. */
export function CheckoutSteps({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider sm:gap-3">
      {STEPS.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step} className="flex items-center gap-2 sm:gap-3" aria-current={active ? "step" : undefined}>
            {index > 0 && <span className={cn("h-px w-5 sm:w-10", done || active ? "bg-brand" : "bg-white/25")} />}
            <span className={cn("flex items-center gap-2", active ? "text-brand" : done ? "text-ink-foreground" : "text-ink-muted")}>
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-[11px]",
                  active ? "bg-brand text-brand-foreground" : done ? "bg-white/15 text-brand" : "border border-white/25"
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
              </span>
              <span className="hidden sm:inline">{step}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
