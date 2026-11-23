"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, LockKeyhole, UserRound } from "lucide-react";
import { getCustomerProfile, updateCustomerName, changeCustomerPassword, CustomerProfileError, type CustomerProfile } from "@/lib/api/customer-profile";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
function Feedback({ error, success }: { error: string; success: string }) {
  return error ? <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p> : success ? <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{success}</p> : null;
}
export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameSuccess, setNameSuccess] = useState("");
  const [password, setPassword] = useState({ current: "", next: "", confirm: "" });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try { const result = await getCustomerProfile(controller.signal); if (!controller.signal.aborted) { setProfile(result.data); setName(result.data.name); localStorage.setItem("customer", JSON.stringify(result.data)); } }
      catch(err) {
        if (controller.signal.aborted) return;
        if (err instanceof CustomerProfileError && err.status === 401) { localStorage.removeItem("customerToken"); localStorage.removeItem("customer"); router.replace("/login"); return; }
        setLoadError(err instanceof Error ? err.message : "Unable to load profile");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [router, refresh]);
  function sessionExpired(err: unknown) {
    if (err instanceof CustomerProfileError && err.status === 401) { localStorage.removeItem("customerToken"); localStorage.removeItem("customer"); router.replace("/login"); }
  }
  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingName) return;
    setSavingName(true); setNameError(""); setNameSuccess("");
    try { const result = await updateCustomerName(name.trim()); setProfile(result.data); setName(result.data.name); localStorage.setItem("customer", JSON.stringify(result.data)); window.dispatchEvent(new Event("customer-profile-updated")); setNameSuccess("Your name has been updated."); }
    catch(err) { sessionExpired(err); setNameError(err instanceof Error ? err.message : "Unable to save name"); }
    finally { setSavingName(false); }
  }
  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingPassword) return;
    setPasswordError(""); setPasswordSuccess("");
    if (password.next !== password.confirm) { setPasswordError("New passwords do not match."); return; }
    if (new TextEncoder().encode(password.next).length > 72) { setPasswordError("Password must not exceed 72 UTF-8 bytes."); return; }
    setSavingPassword(true);
    try { await changeCustomerPassword(password.current, password.next); setPassword({ current: "", next: "", confirm: "" }); setPasswordSuccess("Your password has been changed. Existing signed-in sessions remain active until they expire."); }
    catch(err) { sessionExpired(err); setPasswordError(err instanceof Error ? err.message : "Unable to change password"); }
    finally { setSavingPassword(false); }
  }
  return <main className="min-h-screen bg-neutral-50"><div className="mx-auto max-w-5xl space-y-7 px-4 py-10 lg:px-8"><Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Back to store</Link><div><h1 className="text-3xl font-bold tracking-tight">My Profile</h1><p className="mt-2 text-sm text-muted-foreground">Manage your personal information and account password.</p></div>
    {loading ? <p role="status" className="py-16 text-center"><Loader2 className="mr-2 inline size-5 animate-spin" />Loading your profile...</p> : loadError ? <div><Feedback error={loadError} success="" /><Button className="mt-4" variant="outline" onClick={() => { setLoadError(""); setLoading(true); setRefresh(value=>value+1); }}>Try Again</Button></div> : profile && <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5" />Personal Information</CardTitle></CardHeader><CardContent><form className="space-y-5" onSubmit={saveName}><div className="space-y-2"><Label htmlFor="customer-name">Full Name</Label><Input id="customer-name" autoComplete="name" required minLength={2} maxLength={100} disabled={savingName} value={name} onChange={event=>setName(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="customer-email">Email</Label><Input id="customer-email" type="email" value={profile.email} readOnly className="bg-muted/50" /><p className="text-xs text-muted-foreground">Your sign-in email. Contact the store if you need to change it.</p></div><p className="text-xs text-muted-foreground">Member since {new Date(profile.createdAt).toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" })}</p><Feedback error={nameError} success={nameSuccess} /><div className="flex gap-2"><Button type="submit" disabled={savingName || name.trim()===profile.name}>{savingName && <Loader2 className="mr-2 size-4 animate-spin" />}{savingName ? "Saving..." : "Save Changes"}</Button><Button type="button" variant="outline" disabled={savingName || name===profile.name} onClick={()=> { setName(profile.name); setNameError(""); setNameSuccess(""); }}>Cancel</Button></div></form></CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><LockKeyhole className="size-5" />Change Password</CardTitle><p className="text-sm text-muted-foreground">Use a unique password with at least 8 characters.</p></CardHeader><CardContent><form className="space-y-5" onSubmit={savePassword}>{([{ key: "current", label: "Current Password", autoComplete: "current-password" }, { key: "next", label: "New Password", autoComplete: "new-password" }, { key: "confirm", label: "Confirm New Password", autoComplete: "new-password" }] as const).map(field=><div key={field.key} className="space-y-2"><Label htmlFor={`password-${field.key}`}>{field.label}</Label><Input id={`password-${field.key}`} type="password" autoComplete={field.autoComplete} required minLength={field.key === "current" ? 1 : 8} maxLength={field.key === "current" ? 1000 : 72} disabled={savingPassword} value={password[field.key]} onChange={event=>setPassword({ ...password, [field.key]: event.target.value })} /></div>)}<Feedback error={passwordError} success={passwordSuccess} /><Button type="submit" disabled={savingPassword}>{savingPassword && <Loader2 className="mr-2 size-4 animate-spin" />}{savingPassword ? "Updating..." : "Update Password"}</Button></form></CardContent></Card>
    </div>}
  </div></main>;
}
