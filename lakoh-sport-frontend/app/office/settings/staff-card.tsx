"use client";
// KAD AKAUN STAFF: senarai akaun Office dan tambah Sales Admin baru.

import { useEffect, useState } from "react";
import { Loader2, Trash2, UserPlus, Users } from "lucide-react";

import { PasswordChecklist } from "@/components/account/password-checklist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addSalesAdmin, getStaffAccounts, removeStaffAccount, type AdminProfile } from "@/lib/api/admin-settings";
import { passwordProblem } from "@/lib/password-policy";

const EMPTY = { name: "", email: "", password: "", confirm: "", currentPassword: "" };
const ROLE_LABEL: Record<AdminProfile["role"], string> = { ADMIN: "Admin", SALES_ADMIN: "Sales Admin" };

/** Office › Settings: who can sign in to the Office, and adding a Sales Admin. */
/**
 * KOMPONEN: StaffCard (tab Staff, Admin sahaja)
 * Senarai semua akaun Office, butang buang bagi setiap Sales Admin, dan borang tambah Sales Admin.
 * Kata laluan untuk staf baru ditaip oleh Admin sendiri (tidak dihantar melalui chat atau email).
 */
export function StaffCard() {
  const [staff, setStaff] = useState<AdminProfile[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [listMessage, setListMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    getStaffAccounts()
      .then((result) => setStaff(result.data))
      .catch((error) => {
        setStaff([]);
        setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to load staff accounts" });
      });
  }, []);

  const field = (key: keyof typeof EMPTY) => ({
    value: form[key],
    disabled: saving,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [key]: event.target.value })),
  });

  // Buang akaun Sales Admin (dia tidak boleh log masuk lagi).
  // FUNGSI: remove - minta pengesahan, kemudian buang akaun Sales Admin; ia terus tidak boleh log masuk.
  async function remove(person: AdminProfile) {
    if (removing || !window.confirm(`Remove ${person.name}? They will be signed out and can no longer sign in to the Office.`)) return;
    setRemoving(person.id);
    setListMessage(null);
    try {
      const result = await removeStaffAccount(person.id);
      setStaff((current) => (current ?? []).filter((item) => item.id !== person.id));
      setListMessage({ ok: true, text: `${result.message}.` });
    } catch (error) {
      setListMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to remove the staff account" });
    } finally {
      setRemoving(null);
    }
  }

  // Tambah akaun Sales Admin.
  // FUNGSI: add - semak kata laluan sama dan cukup kuat, kemudian cipta akaun Sales Admin dengan pengesahan kata laluan Admin.
  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setMessage(null);
    if (form.password !== form.confirm) return setMessage({ ok: false, text: "The two passwords do not match." });
    const problem = passwordProblem(form.password);
    if (problem) return setMessage({ ok: false, text: `${problem}.` });
    setSaving(true);
    try {
      const result = await addSalesAdmin({ name: form.name, email: form.email, password: form.password, currentPassword: form.currentPassword });
      setStaff((current) => [...(current ?? []), result.data]);
      setForm(EMPTY);
      setMessage({ ok: true, text: `${result.message}. Give them the email and password in person, not by chat or email. They can change the password in their own Settings.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to add the staff account" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-5" />
          Staff accounts
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Who can sign in to the Office. A Sales Admin sees stock on the dashboard and manages products, messages, reviews and customer designs. Orders, payments, customers, bookings, promo codes, reports and settings stay with Admins.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {!staff ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading...
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {staff.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{person.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant={person.role === "ADMIN" ? "default" : "secondary"}>{ROLE_LABEL[person.role]}</Badge>
                  {person.role === "SALES_ADMIN" && (
                    <Button type="button" size="sm" variant="ghost" disabled={removing !== null} aria-label={`Remove ${person.name}`} onClick={() => void remove(person)}>
                      {removing === person.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {listMessage && (
          <p role={listMessage.ok ? "status" : "alert"} className={listMessage.ok ? "rounded-md border bg-muted p-3 text-sm" : "rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"}>
            {listMessage.text}
          </p>
        )}

        <form className="space-y-4 border-t pt-5" onSubmit={add}>
          <p className="flex items-center gap-2 font-medium">
            <UserPlus className="size-4" /> Add a Sales Admin
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="staff-name">Full name</Label>
              <Input id="staff-name" autoComplete="off" required minLength={2} maxLength={100} {...field("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-email">Email (used to sign in)</Label>
              <Input id="staff-email" type="email" autoComplete="off" required maxLength={191} {...field("email")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-password">Password for them</Label>
              <Input id="staff-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} {...field("password")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-confirm">Confirm their password</Label>
              <Input id="staff-confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={72} {...field("confirm")} />
            </div>
          </div>
          <PasswordChecklist password={form.password} />
          <div className="space-y-2 sm:max-w-sm">
            <Label htmlFor="staff-current">Your current password</Label>
            <Input id="staff-current" type="password" autoComplete="current-password" required maxLength={1000} {...field("currentPassword")} />
            <p className="text-xs text-muted-foreground">Confirms that it is you adding a staff account.</p>
          </div>
          {message && (
            <p role={message.ok ? "status" : "alert"} className={message.ok ? "rounded-md border bg-muted p-3 text-sm" : "rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"}>
              {message.text}
            </p>
          )}
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <UserPlus className="mr-2 size-4" />}
            {saving ? "Adding..." : "Add Sales Admin"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
