"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Camera, ChevronRight, CircleCheckBig, CreditCard, Loader2, PackageOpen, Trash2, Truck } from "lucide-react";

import { AccountPanel, CustomerAvatar, Feedback, storeCustomer } from "@/components/account/account-shell";
import { orderStage, type OrderStage } from "@/components/account/order-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getCustomerProfile,
  removeCustomerAvatar,
  updateCustomerName,
  uploadCustomerAvatar,
  CustomerProfileError,
  type CustomerProfile,
} from "@/lib/api/customer-profile";

const AVATAR_MAX_BYTES = 3 * 1024 * 1024;
import { getMyOrders } from "@/lib/api/orders";

const STAGES: { stage: OrderStage; label: string; icon: typeof CreditCard }[] = [
  { stage: "to-pay", label: "To Pay", icon: CreditCard },
  { stage: "processing", label: "Processing", icon: PackageOpen },
  { stage: "shipped", label: "Shipped", icon: Truck },
  { stage: "completed", label: "Completed", icon: CircleCheckBig },
];

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [counts, setCounts] = useState<Record<OrderStage, number> | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const avatarInput = useRef<HTMLInputElement>(null);

  function sessionExpired(err: unknown) {
    if (err instanceof CustomerProfileError && err.status === 401) {
      localStorage.removeItem("customerToken");
      localStorage.removeItem("customer");
      router.replace("/login?redirect=/profile");
      return true;
    }
    return false;
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await getCustomerProfile(controller.signal);
        if (controller.signal.aborted) return;
        setProfile(result.data);
        setName(result.data.name);
        storeCustomer(result.data);
      } catch (err) {
        if (controller.signal.aborted || sessionExpired(err)) return;
        setLoadError(err instanceof Error ? err.message : "Unable to load profile");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
      // Order counts for the purchase strip (not essential: hide them if this fails).
      try {
        const token = localStorage.getItem("customerToken");
        if (!token) return;
        const orders = (await getMyOrders(token)).data ?? [];
        if (controller.signal.aborted) return;
        const next = { "to-pay": 0, processing: 0, shipped: 0, completed: 0, cancelled: 0 };
        for (const order of orders) next[orderStage(order)]++;
        setCounts(next);
      } catch {}
    }
    void load();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when asked
  }, [refresh]);

  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const result = await updateCustomerName(name.trim());
      setProfile(result.data);
      setName(result.data.name);
      storeCustomer(result.data);
      setSuccess("Your name has been updated.");
    } catch (err) {
      sessionExpired(err);
      setError(err instanceof Error ? err.message : "Unable to save name");
    } finally {
      setSaving(false);
    }
  }

  async function changeAvatar(file: File | undefined) {
    if (!file || avatarBusy) return;
    setAvatarError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setAvatarError("Choose a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarError("That image is over 3MB. Choose a smaller one.");
      return;
    }
    setAvatarBusy(true);
    try {
      const result = await uploadCustomerAvatar(file);
      setProfile(result.data);
      storeCustomer(result.data);
    } catch (err) {
      sessionExpired(err);
      setAvatarError(err instanceof Error ? err.message : "Unable to upload your picture");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function deleteAvatar() {
    if (avatarBusy) return;
    setAvatarError("");
    setAvatarBusy(true);
    try {
      const result = await removeCustomerAvatar();
      setProfile(result.data);
      storeCustomer(result.data);
    } catch (err) {
      sessionExpired(err);
      setAvatarError(err instanceof Error ? err.message : "Unable to remove your picture");
    } finally {
      setAvatarBusy(false);
    }
  }

  if (loading) {
    return (
      <p role="status" className="rounded-2xl border bg-card py-20 text-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 inline size-5 animate-spin" />
        Loading your profile...
      </p>
    );
  }
  if (loadError || !profile) {
    return (
      <div className="space-y-4 rounded-2xl border bg-card p-6">
        <Feedback error={loadError || "Unable to load profile"} success="" />
        <Button
          variant="outline"
          onClick={() => {
            setLoadError("");
            setLoading(true);
            setRefresh((value) => value + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  const memberSince = new Date(profile.createdAt).toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" });

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="bg-stadium flex flex-wrap items-center gap-5 rounded-2xl p-6 sm:p-8">
        <CustomerAvatar
          name={profile.name}
          avatarUrl={profile.avatarUrl}
          className="size-16 bg-brand text-2xl text-brand-foreground ring-4 ring-white/10"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand">Welcome back</p>
          <p className="text-display line-clamp-2 break-words text-3xl font-extrabold sm:text-5xl">{profile.name}</p>
          <p className="mt-1 text-sm text-ink-muted">Member since {memberSince}</p>
        </div>
        <Link
          href="/jersey-designer"
          className="inline-flex h-10 basis-full items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/85 sm:basis-auto"
        >
          Design a new kit
        </Link>
      </div>

      {/* My purchase strip */}
      <div className="rounded-2xl border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-5 py-3.5 sm:px-7">
          <h2 className="font-heading text-xl font-bold uppercase">My Purchase</h2>
          <Link href="/profile/orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            View all orders <ChevronRight className="size-4" />
          </Link>
        </div>
        <div className="grid grid-cols-4">
          {STAGES.map((item) => (
            <Link
              key={item.stage}
              href={`/profile/orders?tab=${item.stage}`}
              className="group flex flex-col items-center gap-2 px-2 py-5 text-center transition-colors hover:bg-muted/60"
            >
              <span className="relative">
                <item.icon className="size-7 stroke-[1.5] text-foreground/80 group-hover:text-foreground" />
                {!!counts?.[item.stage] && (
                  <span className="absolute -right-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-brand-foreground ring-2 ring-card">
                    {counts[item.stage]}
                  </span>
                )}
              </span>
              <span className="text-xs font-medium sm:text-sm">{item.label}</span>
            </Link>
          ))}
        </div>
        <Link
          href="/profile/bookings"
          className="flex items-center justify-between border-t px-5 py-3.5 text-sm transition-colors hover:bg-muted/60 sm:px-7"
        >
          <span className="flex items-center gap-2 font-medium">
            <CalendarDays className="size-4 text-brand-strong" /> My pitch bookings
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      </div>

      {/* Profile form */}
      <AccountPanel title="My Profile" description="Manage your personal information.">
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_200px]">
          <form className="space-y-5" onSubmit={saveName}>
            <div className="grid gap-2 sm:grid-cols-[130px_minmax(0,1fr)] sm:items-center">
              <Label htmlFor="customer-name" className="text-muted-foreground sm:justify-end">
                Full name
              </Label>
              <Input
                id="customer-name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                disabled={saving}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-10"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-[130px_minmax(0,1fr)] sm:items-start">
              <Label htmlFor="customer-email" className="text-muted-foreground sm:mt-3 sm:justify-end">
                Email
              </Label>
              <div>
                <Input id="customer-email" type="email" value={profile.email} readOnly className="h-10 bg-muted/50" />
                <p className="mt-1.5 text-xs text-muted-foreground">Your sign-in email. Contact the store if you need to change it.</p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-[130px_minmax(0,1fr)] sm:items-center">
              <span className="text-sm font-medium text-muted-foreground sm:text-right">Member since</span>
              <span className="text-sm">{memberSince}</span>
            </div>
            <div className="space-y-4 sm:pl-[146px]">
              <Feedback error={error} success={success} />
              <div className="flex gap-2">
                <Button type="submit" variant="brand" size="lg" className="px-6" disabled={saving || name.trim() === profile.name}>
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={saving || name === profile.name}
                  onClick={() => {
                    setName(profile.name);
                    setError("");
                    setSuccess("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </form>

          <div className="flex flex-col items-center gap-3 border-t pt-6 text-center md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              disabled={avatarBusy}
              aria-label={profile.avatarUrl ? "Change profile picture" : "Upload profile picture"}
              className="group relative rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/50"
            >
              <CustomerAvatar name={profile.name} avatarUrl={profile.avatarUrl} className="size-24 text-4xl" />
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera className="size-6" />
              </span>
              {avatarBusy && (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white">
                  <Loader2 className="size-6 animate-spin" />
                </span>
              )}
            </button>
            <input
              ref={avatarInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                void changeAvatar(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <p className="text-sm font-medium">{profile.name}</p>
            <div className="flex flex-col items-center gap-1.5">
              <Button type="button" size="sm" variant="outline" disabled={avatarBusy} onClick={() => avatarInput.current?.click()}>
                <Camera className="size-4" /> {profile.avatarUrl ? "Change picture" : "Upload picture"}
              </Button>
              {profile.avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => void deleteAvatar()}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50"
                >
                  <Trash2 className="size-3" /> Remove picture
                </button>
              )}
              <p className="text-[11px] text-muted-foreground">PNG, JPG or WebP · max 3MB</p>
              {avatarError && <p className="text-xs text-destructive">{avatarError}</p>}
            </div>
            <Link href="/profile/password" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Change password
            </Link>
          </div>
        </div>
      </AccountPanel>
    </div>
  );
}
