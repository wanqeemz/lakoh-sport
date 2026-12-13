"use client";
// HALAMAN PROFIL - KATA LALUAN & KESELAMATAN: tukar kata laluan,
// log masuk dua langkah dan akaun Google/Facebook yang dipautkan.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck, ShieldCheck } from "lucide-react";

import { AccountPanel, Feedback } from "@/components/account/account-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeCustomerPassword, CustomerProfileError, getCustomerSecurity, setTwoFactor, type CustomerSecurity } from "@/lib/api/customer-profile";
import { passwordProblem } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/account/password-checklist";
import { cn } from "@/lib/utils";

/** Profile › Password & Security: change (or first set) the password, two-step sign-in, linked accounts. */
// Komponen utama halaman keselamatan.
export default function PasswordSecurityPage() {
  const router = useRouter();
  const [security, setSecurity] = useState<CustomerSecurity | null>(null);
  const [loadError, setLoadError] = useState("");

  const signOutIfExpired = (err: unknown) => {
    if (err instanceof CustomerProfileError && err.status === 401) {
      localStorage.removeItem("customerToken");
      localStorage.removeItem("customer");
      router.replace("/login?redirect=/profile/password");
    }
  };

  useEffect(() => {
    getCustomerSecurity()
      .then(setSecurity)
      .catch((err) => {
        signOutIfExpired(err);
        setLoadError(err instanceof Error ? err.message : "Unable to load your security settings");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  return (
    <AccountPanel title="Password & Security" description="For your account's security, do not share your password or sign-in codes with anyone.">
      {!security ? (
        loadError ? (
          <Feedback error={loadError} success="" />
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </p>
        )
      ) : (
        <div className="space-y-10">
          <PasswordForm security={security} onChanged={() => setSecurity({ ...security, hasPassword: true })} onExpired={signOutIfExpired} />
          <TwoFactor security={security} onChanged={(enabled) => setSecurity({ ...security, twoFactorEnabled: enabled })} onExpired={signOutIfExpired} />
          <LinkedAccounts security={security} />
        </div>
      )}
    </AccountPanel>
  );
}

// Borang tukar kata laluan.
function PasswordForm({ security, onChanged, onExpired }: { security: CustomerSecurity; onChanged: () => void; onExpired: (err: unknown) => void }) {
  const setting = !security.hasPassword;
  const fields = [
    ...(setting ? [] : [{ key: "current", label: "Current password", autoComplete: "current-password" }] as const),
    { key: "next", label: "New password", autoComplete: "new-password" },
    { key: "confirm", label: "Confirm password", autoComplete: "new-password" },
  ] as const;
  const [password, setPassword] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");
    if (password.next !== password.confirm) {
      setError("New passwords do not match.");
      return;
    }
    const problem = passwordProblem(password.next);
    if (problem) {
      setError(`${problem}.`);
      return;
    }
    setSaving(true);
    try {
      await changeCustomerPassword(password.current, password.next);
      setPassword({ current: "", next: "", confirm: "" });
      setSuccess(setting ? "Password set. You can now also sign in with your email and password." : "Your password has been changed. Existing signed-in sessions remain active until they expire.");
      onChanged();
    } catch (err) {
      onExpired(err);
      setError(err instanceof Error ? err.message : "Unable to change password");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid gap-8 md:grid-cols-[minmax(0,1fr)_220px]">
      <form className="space-y-5" onSubmit={save}>
        <div>
          <h2 className="font-semibold">{setting ? "Set a password" : "Change password"}</h2>
          {setting && <p className="text-sm text-muted-foreground">You sign in with Google or Facebook. Add a password to also sign in with {security.email}.</p>}
        </div>
        {fields.map((field) => (
          <div key={field.key} className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)] sm:items-center">
            <Label htmlFor={`password-${field.key}`} className="text-muted-foreground sm:justify-end">
              {field.label}
            </Label>
            <Input
              id={`password-${field.key}`}
              type="password"
              className="h-10"
              autoComplete={field.autoComplete}
              required
              minLength={field.key === "current" ? 1 : 8}
              maxLength={field.key === "current" ? 1000 : 72}
              disabled={saving}
              value={password[field.key]}
              onChange={(event) => setPassword({ ...password, [field.key]: event.target.value })}
            />
          </div>
        ))}
        <div className="space-y-4 sm:pl-[166px]">
          <PasswordChecklist password={password.next} />
          <Feedback error={error} success={success} />
          <Button type="submit" variant="brand" size="lg" className="px-6" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {saving ? "Saving..." : setting ? "Set password" : "Update password"}
          </Button>
        </div>
      </form>
      <div className="h-fit rounded-xl bg-muted/60 p-5 text-sm">
        <ShieldCheck className="mb-3 size-7 text-brand-strong" />
        <p className="font-semibold">Tips for a strong password</p>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
          <li>At least 8 characters, no spaces</li>
          <li>Upper and lower case letters, a number and a symbol</li>
          <li>Don’t reuse a password from another site</li>
        </ul>
      </div>
    </section>
  );
}

/** Email code after the password at every sign-in. Changing it asks for the password. */
// Hidupkan/matikan log masuk dua langkah (kod email).
function TwoFactor({ security, onChanged, onExpired }: { security: CustomerSecurity; onChanged: (enabled: boolean) => void; onExpired: (err: unknown) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [current, setCurrent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const enabled = security.twoFactorEnabled;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await setTwoFactor(!enabled, current);
      onChanged(result.data.twoFactorEnabled);
      setSuccess(result.message + ".");
      setConfirming(false);
      setCurrent("");
    } catch (err) {
      onExpired(err);
      setError(err instanceof Error ? err.message : "Unable to update two-step sign-in");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 border-t pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-strong">
            <MailCheck className="size-5" />
          </span>
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              Two-step sign-in
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", enabled ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>
                {enabled ? "On" : "Off"}
              </span>
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              After your password, we email a 6-digit code to {security.email}. Someone who learns your password still can&apos;t sign in without your email.
            </p>
          </div>
        </div>
        {!confirming && (
          <Button
            type="button"
            variant={enabled ? "outline" : "brand"}
            disabled={!security.hasPassword}
            onClick={() => {
              setConfirming(true);
              setError("");
              setSuccess("");
            }}
          >
            {enabled ? "Turn off" : "Turn on"}
          </Button>
        )}
      </div>
      {!security.hasPassword && <p className="text-sm text-muted-foreground">Set a password first: two-step sign-in protects password sign-ins.</p>}
      {confirming && (
        <form onSubmit={save} className="flex flex-wrap items-end gap-3 rounded-xl border bg-muted/30 p-4">
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="two-factor-password">Confirm with your current password</Label>
            <Input id="two-factor-password" type="password" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} className="h-10" />
          </div>
          <Button type="submit" variant={enabled ? "destructive" : "brand"} disabled={saving || !current}>
            {saving && <Loader2 className="size-4 animate-spin" />} {enabled ? "Turn off" : "Turn on"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </form>
      )}
      <Feedback error={error} success={success} />
    </section>
  );
}

// Senarai akaun Google/Facebook yang dipautkan.
function LinkedAccounts({ security }: { security: CustomerSecurity }) {
  const rows = [
    { name: "Email & password", linked: security.hasPassword, note: security.hasPassword ? security.email : "Not set" },
    { name: "Google", linked: security.google, note: security.google ? "Linked: you can use Continue with Google" : "Not linked: sign in once with Google to link it" },
    { name: "Facebook", linked: security.facebook, note: security.facebook ? "Linked: you can use Continue with Facebook" : "Not linked: sign in once with Facebook to link it" },
  ];
  return (
    <section className="space-y-3 border-t pt-8">
      <h2 className="font-semibold">Ways to sign in</h2>
      <ul className="divide-y rounded-xl border">
        {rows.map((row) => (
          <li key={row.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span>
              <span className="block font-medium">{row.name}</span>
              <span className="text-muted-foreground">{row.note}</span>
            </span>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", row.linked ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>
              {row.linked ? "Active" : "Off"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
