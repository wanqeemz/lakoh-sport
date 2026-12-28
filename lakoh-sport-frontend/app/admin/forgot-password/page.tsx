"use client";
// HALAMAN LUPA KATA LALUAN OFFICE: staf masukkan email untuk menerima pautan set semula.

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, MailCheck, ShieldCheck } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestAdminPasswordReset } from "@/lib/api/admin-auth";

export default function AdminForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  // Hantar email ke backend; mesej yang sama dipaparkan sama ada akaun wujud atau tidak.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    try {
      setSent(await requestAdminPasswordReset(email.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send the reset link. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-stadium px-4 py-10">
      <Card className="w-full max-w-md shadow-2xl shadow-black/40">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex flex-col items-center gap-2">
            <BrandLogo tone="auto" priority className="h-16" />
            <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
              <ShieldCheck className="size-3.5" /> Office
            </span>
          </div>
          <div>
            <CardTitle className="text-2xl">Forgot your password?</CardTitle>
            <CardDescription className="mt-2">Enter your Office email and we&apos;ll send you a link to choose a new one.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div role="status" className="space-y-4 text-center">
              <MailCheck className="mx-auto size-10 text-brand-strong" />
              <p className="text-sm">{sent}</p>
              <p className="text-xs text-muted-foreground">The link expires in 30 minutes. Check your spam folder if it doesn&apos;t arrive.</p>
              <Button variant="outline" className="w-full" onClick={() => setSent("")}>
                Send again
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              {error && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Admin email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Enter your admin email"
                  value={email}
                  disabled={sending}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={sending || !email.trim()}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {sending ? "Sending..." : "Send reset link"}
              </Button>
            </form>
          )}
          <p className="mt-5 text-center text-sm">
            <Link href="/admin/login" className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              <ArrowLeft className="size-4" /> Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
