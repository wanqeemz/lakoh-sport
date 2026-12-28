"use client";
// OFFICE - TETAPAN: profil admin, kata laluan, status sambungan dan kad-kad tetapan lain.

import { useEffect, useState } from "react";
import { AlertCircle, BellRing, CreditCard, Loader2, LockKeyhole, Mail, Package, Plug, RefreshCw, Settings, Store, User, Users } from "lucide-react";
import { changeOfficePassword, getOfficeSettings, updateOfficeProfile, type OfficeSettings } from "@/lib/api/admin-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ShippingRatesCard } from "./shipping-rates-card";
import { FabricsCard } from "./fabrics-card";
import { ChatSettingsCard } from "./chat-settings-card";
import { SizeChartsCard } from "./size-charts-card";
import { CompanyCard } from "./company-card";
import { SizesCard } from "./sizes-card";
import { StaffCard } from "./staff-card";
import { methodLabel } from "@/components/payments/payment-methods";
import { passwordProblem } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/account/password-checklist";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PushToggle } from "@/components/pwa/push-toggle";

// KOMPONEN: Feedback - kotak mesej ralat (merah) atau berjaya.
function Feedback({ error, success }: { error: string; success: string }) {
  return error ? <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div> : success ? <p role="status" className="rounded-md border bg-muted p-3 text-sm">{success}</p> : null;
}
// KOMPONEN: Status - satu baris "Configured / Not set" dalam tab Connections.
function Status({ label, ready }: { label: string; ready: boolean }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-sm">{label}</span><Badge variant={ready ? "default" : "secondary"}>{ready ? "Configured" : "Needs setup"}</Badge></div>;
}

// Komponen utama halaman tetapan.
const TABS = [
  { id: "account", label: "My account", icon: User },
  { id: "staff", label: "Staff", icon: Users },
  { id: "store", label: "Store & delivery", icon: Store },
  { id: "products", label: "Products & designer", icon: Package },
  { id: "connections", label: "Connections", icon: Plug },
] as const;
type SettingsTab = (typeof TABS)[number]["id"];
// isSettingsTab: semak sama ada nama tab dalam alamat (#store) adalah sah.
const isSettingsTab = (value: string): value is SettingsTab => TABS.some((item) => item.id === value);

/**
 * HALAMAN OFFICE /office/settings
 * Lima tab untuk Admin: My account, Staff, Store & delivery, Products & designer, Connections.
 * Sales Admin hanya nampak akaunnya sendiri (profil, kata laluan, notifikasi telefon), tanpa bar tab.
 * Tab yang tersembunyi kekal dimuat (hanya disembunyikan), jadi perubahan yang belum disimpan tidak hilang bila menukar tab.
 */
export default function SettingsPage() {
  // The open tab follows the address (#store), so a refresh or a shared link opens the same one.
  const [tab, setTab] = useState<SettingsTab>("account");
  useEffect(() => {
    const fromHash = () => { const value = window.location.hash.slice(1); if (isSettingsTab(value)) setTab(value); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  // FUNGSI: chooseTab - tukar tab dan simpan nama tab dalam alamat (#staff), supaya refresh membuka tab yang sama.
  function chooseTab(next: SettingsTab) {
    setTab(next);
    window.history.replaceState(null, "", next === "account" ? window.location.pathname : `#${next}`);
  }
  const [settings, setSettings] = useState<OfficeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [profile, setProfile] = useState({ name: "", email: "", currentPassword: "" });
  const [password, setPassword] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const dirty = !!settings && (profile.name !== settings.profile.name || profile.email !== settings.profile.email);
  const emailChanged = !!settings && profile.email.trim().toLowerCase() !== settings.profile.email.toLowerCase();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await getOfficeSettings(controller.signal);
        if (controller.signal.aborted) return;
        setSettings(result.data); setProfile({ name: result.data.profile.name, email: result.data.profile.email, currentPassword: "" });
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load settings"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [refresh]);
  // Simpan profil admin.
  // FUNGSI: saveProfile - simpan nama/email staf; tukar email memerlukan kata laluan semasa.
  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingProfile) return;
    setSavingProfile(true); setProfileError(""); setProfileSuccess("");
    try {
      const result = await updateOfficeProfile(profile);
      setSettings(current => current ? { ...current, profile: result.data } : current);
      setProfile({ name: result.data.name, email: result.data.email, currentPassword: "" });
      localStorage.setItem("admin", JSON.stringify(result.data));
      window.dispatchEvent(new Event("admin-profile-updated"));
      setProfileSuccess("Your profile has been updated.");
    } catch (err) { setProfileError(err instanceof Error ? err.message : "Unable to update profile"); }
    finally { setSavingProfile(false); }
  }
  // Tukar kata laluan admin.
  // FUNGSI: savePassword - semak dua kata laluan baru sama dan ikut peraturan, kemudian hantar ke server bersama kata laluan semasa.
  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingPassword) return;
    setPasswordError(""); setPasswordSuccess("");
    if (password.newPassword !== password.confirmPassword) { setPasswordError("New passwords do not match."); return; }
    const problem = passwordProblem(password.newPassword);
    if (problem) { setPasswordError(`${problem}.`); return; }
    setSavingPassword(true);
    try {
      await changeOfficePassword({ currentPassword: password.currentPassword, newPassword: password.newPassword });
      setPassword({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordSuccess("Your password has been changed. Existing signed-in sessions remain active until they expire.");
    } catch (err) { setPasswordError(err instanceof Error ? err.message : "Unable to change password"); }
    finally { setSavingPassword(false); }
  }
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Settings className="size-6" />Settings</h1><p className="text-sm text-muted-foreground">Manage your account, security and service connections.</p></div><Button variant="outline" disabled={loading || savingProfile || savingPassword || dirty || !!password.currentPassword || !!password.newPassword || !!password.confirmPassword} onClick={() => { setLoading(true); setError(""); setRefresh(value => value + 1); }}>{loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh</Button></div>
    <Feedback error={error} success="" />
    {loading ? <div role="status" className="py-16 text-center"><Loader2 className="mr-2 inline size-5 animate-spin" />Loading settings...</div> : !error && settings && <>
      {(() => {
        const connections = settings.connections;
        const isAdmin = settings.profile.role === "ADMIN" && !!connections;
        // The account tab is the whole page for a Sales Admin; Admins also get the store set-up tabs.
        const tabs = isAdmin ? TABS : TABS.slice(0, 1);
        const active = tabs.some((item) => item.id === tab) ? tab : "account";
        // Every tab stays mounted (only hidden), so switching tabs never loses unsaved changes.
        const panel = (id: SettingsTab, children: React.ReactNode) => (
          <div role="tabpanel" id={`settings-${id}`} aria-labelledby={`settings-tab-${id}`} hidden={active !== id} className="grid items-start gap-6 lg:grid-cols-2">
            {children}
          </div>
        );
        return <>
          {tabs.length > 1 && <div role="tablist" aria-label="Settings sections" className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1" onKeyDown={(event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            const next = tabs[(tabs.findIndex((item) => item.id === active) + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length].id;
            chooseTab(next); document.getElementById(`settings-tab-${next}`)?.focus();
          }}>
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} id={`settings-tab-${id}`} type="button" role="tab" aria-selected={active === id} aria-controls={`settings-${id}`} tabIndex={active === id ? 0 : -1} onClick={() => chooseTab(id)}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${active === id ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <Icon className="size-4" />{label}
              </button>
            ))}
          </div>}
          {panel("account", <>
          <div className="flex min-w-0 flex-col gap-6">
            <Card><CardHeader><CardTitle className="flex items-center gap-2"><User className="size-5" />Account Profile</CardTitle><p className="text-sm text-muted-foreground">Keep your name and sign-in email up to date.</p></CardHeader><CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground"><Badge variant="outline">{settings.profile.role}</Badge><span>Joined {new Date(settings.profile.createdAt).toLocaleDateString("en-MY", { dateStyle: "medium" })}</span></div>
            <div className="space-y-2"><Label htmlFor="admin-name">Full Name</Label><Input id="admin-name" autoComplete="name" required minLength={2} maxLength={100} disabled={savingProfile} value={profile.name} onChange={event => setProfile({ ...profile, name: event.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="admin-email">Email</Label><Input id="admin-email" type="email" autoComplete="username" required maxLength={191} disabled={savingProfile} value={profile.email} onChange={event => setProfile({ ...profile, email: event.target.value })} /><p className="text-xs text-muted-foreground">This address is used to sign in to the office.</p></div>
            {emailChanged && <div className="space-y-2"><Label htmlFor="profile-password">Current Password</Label><Input id="profile-password" type="password" autoComplete="current-password" required maxLength={1000} disabled={savingProfile} value={profile.currentPassword} onChange={event => setProfile({ ...profile, currentPassword: event.target.value })} /><p className="text-xs text-muted-foreground">Verify your password to change your sign-in email.</p></div>}
            <Feedback error={profileError} success={profileSuccess} />
            <div className="flex gap-2"><Button type="submit" disabled={savingProfile || !dirty}>{savingProfile && <Loader2 className="mr-2 size-4 animate-spin" />}{savingProfile ? "Saving..." : "Save Profile"}</Button><Button type="button" variant="outline" disabled={savingProfile || !dirty} onClick={() => { setProfile({ name: settings.profile.name, email: settings.profile.email, currentPassword: "" }); setProfileError(""); setProfileSuccess(""); }}>Cancel</Button></div>
          </form>
        </CardContent></Card>
            <Card><CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="size-5" />Phone notifications</CardTitle><p className="text-sm text-muted-foreground">Get office notifications on this phone or computer, even when the office isn&apos;t open. Turn it on for each device.</p></CardHeader><CardContent><PushToggle audience="admin" /></CardContent></Card>
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <Card><CardHeader><CardTitle className="flex items-center gap-2"><LockKeyhole className="size-5" />Change Password</CardTitle><p className="text-sm text-muted-foreground">Use a unique password: 8+ characters with upper and lower case letters, a number and a symbol.</p></CardHeader><CardContent><form onSubmit={savePassword} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="current-password">Current Password</Label><Input id="current-password" type="password" autoComplete="current-password" required maxLength={1000} disabled={savingPassword} value={password.currentPassword} onChange={event => setPassword({ ...password, currentPassword: event.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="new-password">New Password</Label><Input id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} disabled={savingPassword} value={password.newPassword} onChange={event => setPassword({ ...password, newPassword: event.target.value })} /><PasswordChecklist password={password.newPassword} /></div>
          <div className="space-y-2"><Label htmlFor="confirm-password">Confirm New Password</Label><Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} disabled={savingPassword} value={password.confirmPassword} onChange={event => setPassword({ ...password, confirmPassword: event.target.value })} /></div>
          <Feedback error={passwordError} success={passwordSuccess} />
          <Button type="submit" disabled={savingPassword}>{savingPassword && <Loader2 className="mr-2 size-4 animate-spin" />}{savingPassword ? "Updating..." : "Update Password"}</Button>
        </form></CardContent></Card>
          </div>
          </>)}
          {isAdmin && connections && <>
            {panel("staff", <div className="lg:col-span-2"><StaffCard /></div>)}
            {panel("store", <>
          <div className="flex min-w-0 flex-col gap-6">
            <CompanyCard />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <ChatSettingsCard />
          </div>
              <div className="lg:col-span-2"><ShippingRatesCard /></div>
            </>)}
            {panel("products", <>
          <div className="flex min-w-0 flex-col gap-6">
            <FabricsCard />
            <SizesCard />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <SizeChartsCard />
          </div>
            </>)}
            {panel("connections", <>
          <div className="flex min-w-0 flex-col gap-6">
            <Card><CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="size-5" />Stripe payments</CardTitle><p className="text-sm text-muted-foreground">Card and QR payments for orders and pitch bookings.</p></CardHeader><CardContent className="space-y-4"><Status label="Secret key" ready={connections.stripe.secretKeyConfigured} /><div className="flex items-center justify-between text-sm"><span>Mode</span><Badge variant={connections.stripe.testMode ? "secondary" : "default"}>{!connections.stripe.secretKeyConfigured ? "Not set" : connections.stripe.testMode ? "Test" : "Live"}</Badge></div><Status label="Webhook signing secret" ready={connections.stripe.webhookConfigured} /><div className="flex items-center justify-between gap-4 text-sm"><span>Payment methods</span><span className="text-right font-medium">{connections.stripe.methods.map(methodLabel).join(", ")}</span></div><p className="border-t pt-4 text-xs text-muted-foreground">Set STRIPE_SECRET_KEY (and STRIPE_WEBHOOK_SECRET once the site is online) in the backend environment file, then restart the backend. Turn on each payment method in the Stripe Dashboard › Settings › Payment methods. Refunds are made in the Stripe Dashboard.</p></CardContent></Card>
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <Card><CardHeader><CardTitle className="flex items-center gap-2"><Mail className="size-5" />Email & System</CardTitle><p className="text-sm text-muted-foreground">Check the configuration used for store email.</p></CardHeader><CardContent className="space-y-4"><Status label="SMTP host" ready={connections.email.hostConfigured} /><Status label="SMTP username" ready={connections.email.userConfigured} /><Status label="SMTP password" ready={connections.email.passwordConfigured} /><div className="flex items-center justify-between border-t pt-4 text-sm"><span>Office API</span><Badge>Connected</Badge></div><div className="flex items-center justify-between text-sm"><span>Store currency</span><span className="font-medium">MYR (RM)</span></div><p className="text-xs text-muted-foreground">Email credentials are managed in the backend environment file. Save changes there and restart the backend to apply them.</p></CardContent></Card>
          </div>
            </>)}
          </>}
        </>;
      })()}
    </>}
  </div>;
}
