"use client";
// MEDAN KOD PROMO di checkout.

import { useState } from "react";
import { Loader2, TicketPercent, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkPromoCode, promoLabel, type PromoCheck } from "@/lib/api/promo";

/**
 * "Have a promo code?" box for the checkout summary. Checks the code against the
 * items subtotal and reports the discount; the server prices the order again
 * when it is placed. Not a <form>, because it sits inside the checkout form.
 */
export function PromoCodeField({
  subtotal,
  applied,
  onChange,
  disabled,
}: {
  subtotal: number;
  applied: PromoCheck | null;
  onChange: (promo: PromoCheck | null) => void;
  disabled?: boolean;
}) {
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  // Semak kod dengan backend dan papar diskaun.
  async function apply(value = code) {
    const wanted = value.trim().toUpperCase();
    if (!wanted || checking) return;
    setChecking(true);
    setError("");
    try {
      const promo = await checkPromoCode(wanted, subtotal);
      onChange(promo);
      setCode("");
    } catch (err) {
      onChange(null);
      setError(err instanceof Error ? err.message : "Unable to check the promo code");
    } finally {
      setChecking(false);
    }
  }

  if (applied) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-strong/40 bg-brand/15 px-3 py-2.5 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <TicketPercent className="size-4 shrink-0 text-brand-strong" />
          <span className="min-w-0">
            <span className="font-semibold">{applied.code}</span>
            <span className="text-muted-foreground"> · {applied.description || promoLabel(applied)}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={disabled}
          className="rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground"
          aria-label={`Remove promo code ${applied.code}`}
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor="promo-code" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <TicketPercent className="size-3.5" /> Have a promo code?
      </label>
      <div className="flex gap-2">
        <Input
          id="promo-code"
          value={code}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled || checking}
          placeholder="Enter code"
          aria-invalid={!!error}
          aria-describedby={error ? "promo-code-error" : undefined}
          className="h-10 uppercase placeholder:normal-case"
          onChange={(event) => {
            setCode(event.target.value);
            setError("");
          }}
          onKeyDown={(event) => {
            // Enter applies the code instead of placing the order.
            if (event.key === "Enter") {
              event.preventDefault();
              void apply();
            }
          }}
        />
        <Button type="button" variant="outline" className="h-10 px-4" disabled={disabled || checking || !code.trim()} onClick={() => apply()}>
          {checking ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
        </Button>
      </div>
      {error && (
        <p id="promo-code-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
