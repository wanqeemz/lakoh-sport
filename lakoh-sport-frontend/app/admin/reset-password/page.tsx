"use client";
// HALAMAN SET SEMULA KATA LALUAN OFFICE: dibuka dari pautan dalam email.

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetAdminPassword } from "@/lib/api/admin-auth";
import { passwordProblem } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/account/password-checklist";

// Borang kata laluan baru (token diambil dari URL).
function AdminResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const validLink = /^[a-f0-9]{64}$/.test(token);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const router = useRouter();

  // Hantar kata laluan baru ke backend.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const problem = passwordProblem(password);
    if (problem) return setError(`${problem}.`);
    if (password !== confirm) return setError("The two passwords don't match.");
    setSaving(true);
    setError("");
    try {
      await resetAdminPassword(token, password);
      // Straight to sign-in with a "password changed" message.
      setDone(true);
      router.replace("/admin/login?notice=reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset your password. Please try again.");
      setSaving(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-brand-strong" />
        <p className="text-sm">Password changed. Taking you to sign in...</p>
        <Button className="w-full" nativeButton={false} render={<Link href="/admin/login?notice=reset" />}>
          Sign in
        </Button>
      </div>
    );
  }

  if (!validLink) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-destructive">This reset link is invalid or incomplete.</p>
        <Button variant="outline" className="w-full" nativeButton={false} render={<Link href="/admin/forgot-password" />}>
          Request a new link
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}{" "}
          {error.includes("expired") && (
            <Link href="/admin/forgot-password" className="font-medium underline">
              Request a new link
            </Link>
          )}
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="new-password">New password</Label>
        <div className="relative">
          <Input
            id="new-password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            disabled={saving}
            onChange={(event) => setPassword(event.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <PasswordChecklist password={password} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input
          id="confirm-password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          required
          value={confirm}
          disabled={saving}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {saving ? "Saving..." : "Set new password"}
      </Button>
    </form>
  );
}

export default function AdminResetPasswordPage() {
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
            <CardTitle className="text-2xl">Choose a new password</CardTitle>
            <CardDescription className="mt-2">You&apos;ll use it to sign in to the Office.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}>
            <AdminResetPasswordForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
