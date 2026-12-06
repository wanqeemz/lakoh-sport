"use client";
// LANGKAH KOD EMAIL: kotak 6 digit untuk memasukkan kod OTP, dengan butang hantar semula.

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { resendEmailCode, type SignedIn, type Verification } from "@/lib/api/auth";
import { cn } from "@/lib/utils";

const LENGTH = 6;

/**
 * "Check your email": six boxes for the emailed code (typing, pasting and the
 * phone's one-time-code suggestion all work), a resend button with a countdown,
 * and a way back. `verify` turns the code into a signed-in customer.
 */
// Komponen kotak kod.
export function CodeStep({
  verification: initial,
  title,
  description,
  verify,
  onDone,
  onBack,
}: {
  verification: Verification;
  title: string;
  description: string;
  verify: (ticket: string, code: string) => Promise<SignedIn>;
  onDone: (result: SignedIn) => void;
  onBack: () => void;
}) {
  const [verification, setVerification] = useState(initial);
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    boxes.current[0]?.focus();
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const wait = Math.max(0, Math.ceil((new Date(verification.resendAt).getTime() - now) / 1000));

  // Hantar kod untuk disemak.
  async function submit(code: string) {
    if (busy || code.length !== LENGTH) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      onDone(await verify(verification.ticket, code));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check the code.");
      setDigits(Array(LENGTH).fill(""));
      boxes.current[0]?.focus();
      setBusy(false);
    }
  }

  function fill(start: number, text: string) {
    const clean = text.replace(/\D/g, "").slice(0, LENGTH - start);
    if (!clean) return;
    const next = [...digits];
    clean.split("").forEach((digit, offset) => (next[start + offset] = digit));
    setDigits(next);
    setError("");
    const code = next.join("");
    if (code.length === LENGTH && !next.includes("")) void submit(code);
    else boxes.current[Math.min(LENGTH - 1, start + clean.length)]?.focus();
  }

  // Minta kod baru.
  async function resend() {
    if (wait > 0 || busy) return;
    setError("");
    setNotice("");
    try {
      setVerification(await resendEmailCode(verification.ticket));
      setDigits(Array(LENGTH).fill(""));
      setNotice("We sent a new code. Earlier codes no longer work.");
      boxes.current[0]?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send a new code.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand/15 text-brand-strong">
          <MailCheck className="size-6" />
        </span>
        <p className="text-lg font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">
          {description} <span className="font-medium text-foreground">{verification.email}</span>. It expires in 10 minutes.
        </p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(digits.join(""));
        }}
        className="space-y-4"
      >
        <div className="flex justify-center gap-2" role="group" aria-label="6-digit code">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                boxes.current[index] = element;
              }}
              value={digit}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${index + 1}`}
              maxLength={index === 0 ? LENGTH : 1}
              disabled={busy}
              onChange={(event) => {
                const value = event.target.value;
                if (!value) {
                  const next = [...digits];
                  next[index] = "";
                  setDigits(next);
                  return;
                }
                fill(index, value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Backspace" && !digits[index] && index > 0) boxes.current[index - 1]?.focus();
                if (event.key === "ArrowLeft" && index > 0) boxes.current[index - 1]?.focus();
                if (event.key === "ArrowRight" && index < LENGTH - 1) boxes.current[index + 1]?.focus();
              }}
              onPaste={(event) => {
                event.preventDefault();
                fill(index, event.clipboardData.getData("text"));
              }}
              onFocus={(event) => event.target.select()}
              className={cn(
                "size-12 rounded-xl border-2 bg-background text-center font-heading text-2xl font-bold tabular-nums outline-none transition-colors focus:border-brand sm:size-14",
                error && "border-destructive/60"
              )}
            />
          ))}
        </div>

        {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-center text-sm text-emerald-600 dark:text-emerald-400">{notice}</p>}

        <Button type="submit" className="w-full" disabled={busy || digits.includes("")}>
          {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {busy ? "Checking…" : "Verify"}
        </Button>
      </form>

      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back
        </button>
        <button type="button" onClick={() => void resend()} disabled={wait > 0} className="font-medium text-foreground underline-offset-4 hover:underline disabled:text-muted-foreground disabled:no-underline">
          {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
        </button>
      </div>
      <p className="text-center text-xs text-muted-foreground">Can&apos;t find it? Check your spam or promotions folder.</p>
    </div>
  );
}
