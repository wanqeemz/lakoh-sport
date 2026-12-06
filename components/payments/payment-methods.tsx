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

/** "Card", "GrabPay", … for a method Stripe reports (payment.method). */
export function methodLabel(id: string | null | undefined) {
  if (!id) return null;
  const labels: Record<string, string> = { card: "Card", grabpay: "GrabPay", alipay: "Alipay", wechat_pay: "WeChat Pay", fpx: "FPX", paynow: "PayNow", promptpay: "PromptPay", link: "Link" };
  return labels[id] ?? id;
}
