"use client";
// Kaedah bayaran yang diterima (kad, GrabPay ...) dipaparkan sebagai cip.

import { useEffect, useState } from "react";
import { CreditCard, QrCode, Wallet } from "lucide-react";

import { getStripeStatus, type StripeStatus } from "@/lib/api/stripe-payment";
import { cn } from "@/lib/utils";

const iconFor = (id: string) => (id === "card" ? CreditCard : /\(QR\)/.test(id) || ["grabpay", "alipay", "wechat_pay", "paynow", "promptpay"].includes(id) ? QrCode : Wallet);

/** The payment methods that are on at Stripe (Card, GrabPay QR, …), as small chips. */
// Hook: dapatkan senarai kaedah bayaran dari backend.
export function usePaymentMethods() {
  const [status, setStatus] = useState<StripeStatus | null>(null);
  useEffect(() => {
    let active = true;
    void getStripeStatus().then((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return status;
}

export function PaymentMethodChips({ className }: { className?: string }) {
  const status = usePaymentMethods();
  const methods = status?.methods ?? [
    { id: "card", label: "Card" },
    { id: "grabpay", label: "GrabPay (QR)" },
  ];
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="Ways to pay">
      {methods.map((method) => {
        const Icon = iconFor(method.id);
        return (
          <li key={method.id} className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium">
            <Icon className="size-3.5 text-brand-strong" />
            {method.label}
          </li>
        );
      })}
    </ul>
  );
}

const FALLBACK_METHODS = [
  { id: "card", label: "Card" },
  { id: "grabpay", label: "GrabPay (QR)" },
];

const HINTS: Record<string, string> = {
  card: "Visa, Mastercard and other debit or credit cards",
  grabpay: "Scan the QR code with the Grab app, or open GrabPay on your phone",
  alipay: "Scan the QR code with Alipay",
  wechat_pay: "Scan the QR code with WeChat",
  fpx: "Pay from your Malaysian bank account",
  paynow: "Scan the QR code with your banking app",
  promptpay: "Scan the QR code with your banking app",
  link: "Pay with details saved in Link",
};

/** The methods that are on, and the chosen one kept valid (falls back to the first). */
// Hook: senarai kaedah bayaran dan pilihan yang sah.
export function usePaymentChoice(wanted: string | null | undefined) {
  const status = usePaymentMethods();
  const methods = status?.methods?.length ? status.methods : FALLBACK_METHODS;
  const [picked, setPicked] = useState<string | null>(null);
  const preferred = picked ?? wanted ?? "card";
  const method = methods.some((item) => item.id === preferred) ? preferred : methods[0].id;
  return { status, methods, method, setMethod: setPicked };
}

/** Radio cards to pick how to pay (card or a QR wallet) before going to Stripe. */
// Pilih cara bayar: kad atau kod QR.
export function PaymentMethodPicker({
  methods,
  value,
  onChange,
  className,
}: {
  methods: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Payment method" className={cn("grid gap-3 sm:grid-cols-2", className)}>
      {methods.map((method) => {
        const Icon = iconFor(method.id);
        const selected = method.id === value;
        return (
          <button
            key={method.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(method.id)}
            className={cn(
              "flex items-start gap-3 rounded-xl border-2 p-4 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              selected ? "border-brand-strong bg-brand/10 shadow-sm" : "border-border bg-card hover:border-brand-strong/60"
            )}
          >
            <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", selected ? "border-brand-strong" : "border-muted-foreground/70")}>
              {selected && <span className="size-2.5 rounded-full bg-brand-strong" />}
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{method.label}</span>
              {HINTS[method.id] && <span className="mt-0.5 block text-muted-foreground">{HINTS[method.id]}</span>}
            </span>
            <Icon className={cn("size-6 shrink-0", selected ? "text-brand-strong" : "text-muted-foreground")} />
          </button>
        );
      })}
    </div>
  );
}

/** "Card", "GrabPay", … for a method Stripe reports (payment.method). */
export function methodLabel(id: string | null | undefined) {
  if (!id) return null;
  const labels: Record<string, string> = { card: "Card", grabpay: "GrabPay", alipay: "Alipay", wechat_pay: "WeChat Pay", fpx: "FPX", paynow: "PayNow", promptpay: "PromptPay", link: "Link" };
  return labels[id] ?? id;
}
