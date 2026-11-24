"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";

import { AccountPanel, Feedback } from "@/components/account/account-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeCustomerPassword, CustomerProfileError } from "@/lib/api/customer-profile";
import { passwordProblem } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/account/password-checklist";

const FIELDS = [
  { key: "current", label: "Current password", autoComplete: "current-password" },
  { key: "next", label: "New password", autoComplete: "new-password" },
  { key: "confirm", label: "Confirm password", autoComplete: "new-password" },
] as const;

export default function ChangePasswordPage() {
  const router = useRouter();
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
      setSuccess("Your password has been changed. Existing signed-in sessions remain active until they expire.");
    } catch (err) {
      if (err instanceof CustomerProfileError && err.status === 401) {
        localStorage.removeItem("customerToken");
        localStorage.removeItem("customer");
        router.replace("/login?redirect=/profile/password");
      }
      setError(err instanceof Error ? err.message : "Unable to change password");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AccountPanel title="Change Password" description="For your account's security, do not share your password with anyone.">
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_220px]">
        <form className="space-y-5" onSubmit={save}>
          {FIELDS.map((field) => (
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
              {saving ? "Updating..." : "Update password"}
            </Button>
          </div>
        </form>
        <div className="rounded-xl bg-muted/60 p-5 text-sm">
          <ShieldCheck className="mb-3 size-7 text-brand-strong" />
          <p className="font-semibold">Tips for a strong password</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
            <li>At least 8 characters, no spaces</li>
            <li>Upper and lower case letters, a number and a symbol</li>
            <li>Don’t reuse a password from another site</li>
          </ul>
        </div>
      </div>
    </AccountPanel>
  );
}
