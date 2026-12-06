"use client";
// OFFICE - KOD PROMO: senarai, tambah, edit dan padam kod promo.

import { useEffect, useState } from "react";
import { Loader2, Pencil, Plus, RefreshCw, TicketPercent, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAdminPromoCode, getAdminPromoCodes, promoLabel, saveAdminPromoCode, type PromoCode, type PromoCodeInput, type PromoType } from "@/lib/api/promo";

// Form values are strings so fields can be left empty.
type Form = {
  code: string;
  description: string;
  type: PromoType;
  value: string;
  maxDiscount: string;
  minSubtotal: string;
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
};

const EMPTY: Form = {
  code: "",
  description: "",
  type: "PERCENT",
  value: "",
  maxDiscount: "",
  minSubtotal: "0",
  startsAt: "",
  endsAt: "",
  usageLimit: "",
  perCustomerLimit: "1",
  isActive: true,
};

// <input type="datetime-local"> works in local time without a zone.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));
const money = (value: number) => `RM ${value.toFixed(2)}`;
const shortDate = (iso: string) => new Date(iso).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

function formFrom(promo: PromoCode): Form {
  return {
    code: promo.code,
    description: promo.description ?? "",
    type: promo.type,
    value: String(promo.value),
    maxDiscount: promo.maxDiscount === null ? "" : String(promo.maxDiscount),
    minSubtotal: String(promo.minSubtotal),
    startsAt: toLocalInput(promo.startsAt),
    endsAt: toLocalInput(promo.endsAt),
    usageLimit: promo.usageLimit === null ? "" : String(promo.usageLimit),
    perCustomerLimit: promo.perCustomerLimit === null ? "" : String(promo.perCustomerLimit),
    isActive: promo.isActive,
  };
}

function inputFrom(form: Form): PromoCodeInput {
  return {
    code: form.code.trim().toUpperCase(),
    description: form.description.trim() || null,
    type: form.type,
    value: Number(form.value),
    maxDiscount: form.type === "PERCENT" ? numberOrNull(form.maxDiscount) : null,
    minSubtotal: Number(form.minSubtotal || 0),
    startsAt: fromLocalInput(form.startsAt),
    endsAt: fromLocalInput(form.endsAt),
    usageLimit: numberOrNull(form.usageLimit),
    perCustomerLimit: numberOrNull(form.perCustomerLimit),
    isActive: form.isActive,
  };
}

/** Where a code stands right now, for the badge. */
function stateOf(promo: PromoCode): { label: string; variant: "default" | "secondary" | "destructive" | "outline" } {
  const now = Date.now();
  if (!promo.isActive) return { label: "Off", variant: "secondary" };
  if (promo.endsAt && new Date(promo.endsAt).getTime() < now) return { label: "Expired", variant: "outline" };
  if (promo.startsAt && new Date(promo.startsAt).getTime() > now) return { label: "Scheduled", variant: "outline" };
  if (promo.usageLimit !== null && promo.used >= promo.usageLimit) return { label: "Used up", variant: "outline" };
  return { label: "Active", variant: "default" };
}

// Komponen utama halaman kod promo.
export default function OfficePromoCodesPage() {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<PromoCode | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Muat senarai kod promo.
  useEffect(() => {
    const controller = new AbortController();
    getAdminPromoCodes(controller.signal)
      .then((data) => {
        setPromos(data);
        setError("");
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load promo codes");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  function open(promo: PromoCode | "new") {
    setEditing(promo);
    setForm(promo === "new" ? EMPTY : formFrom(promo));
    setFormError("");
    setNotice("");
  }

  // Simpan kod promo (baru atau dikemas kini).
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !editing) return;
    setSaving(true);
    setFormError("");
    try {
      await saveAdminPromoCode(inputFrom(form), editing === "new" ? undefined : editing.id);
      setNotice(editing === "new" ? "Promo code created." : "Promo code saved. Orders already placed keep their discount.");
      setEditing(null);
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the promo code");
    } finally {
      setSaving(false);
    }
  }

  // Padam kod promo.
  async function remove(promo: PromoCode) {
    if (!window.confirm(`Delete promo code ${promo.code}?`)) return;
    setError("");
    setNotice("");
    try {
      await deleteAdminPromoCode(promo.id);
      setNotice("Promo code deleted.");
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete the promo code");
    }
  }

  const percent = form.type === "PERCENT";
  const usedLocked = editing !== null && editing !== "new" && editing.used > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Promo Codes</h1>
          <p className="text-sm text-muted-foreground">Discount codes customers type at checkout. They take money off the items, not delivery.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" disabled={loading || editing !== null} onClick={() => { setLoading(true); setRefresh((value) => value + 1); }}>
            <RefreshCw className="mr-2 size-4" />Refresh
          </Button>
          <Button disabled={editing !== null} onClick={() => open("new")}>
            <Plus className="mr-2 size-4" />New Code
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{notice}</p>}

      {editing !== null && (
        <Card>
          <CardHeader>
            <CardTitle>{editing === "new" ? "New Promo Code" : `Edit ${editing.code}`}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="promo-code">Code</Label>
                  <Input
                    id="promo-code"
                    required
                    minLength={3}
                    maxLength={40}
                    pattern="[A-Za-z0-9_\-]+"
                    disabled={saving || usedLocked}
                    className="uppercase placeholder:normal-case"
                    placeholder="e.g. RAYA10"
                    value={form.code}
                    onChange={(event) => set("code", event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {usedLocked ? "Already used on orders, so the code can't be renamed." : "Letters, numbers, - and _. Customers can type it in any case."}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="promo-description">Description (shown to the customer)</Label>
                  <Input id="promo-description" maxLength={200} disabled={saving} placeholder="e.g. Hari Raya 10% off" value={form.description} onChange={(event) => set("description", event.target.value)} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="promo-type">Discount type</Label>
                  <select id="promo-type" className="h-9 w-full rounded-md border bg-background px-3 text-sm" disabled={saving} value={form.type} onChange={(event) => set("type", event.target.value as PromoType)}>
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FIXED">Fixed amount (RM)</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="promo-value">{percent ? "Percent off" : "Amount off (RM)"}</Label>
                  <Input id="promo-value" type="number" required min="0.01" max={percent ? 100 : 100000} step="0.01" disabled={saving} value={form.value} onChange={(event) => set("value", event.target.value)} />
                </div>
                {percent && (
                  <div className="space-y-2">
                    <Label htmlFor="promo-max">Max discount (RM, optional)</Label>
                    <Input id="promo-max" type="number" min="0.01" step="0.01" disabled={saving} placeholder="No cap" value={form.maxDiscount} onChange={(event) => set("maxDiscount", event.target.value)} />
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="promo-min">Minimum items total (RM)</Label>
                  <Input id="promo-min" type="number" min="0" step="0.01" disabled={saving} value={form.minSubtotal} onChange={(event) => set("minSubtotal", event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="promo-usage">Total uses (optional)</Label>
                  <Input id="promo-usage" type="number" min="1" step="1" disabled={saving} placeholder="Unlimited" value={form.usageLimit} onChange={(event) => set("usageLimit", event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="promo-per-customer">Uses per customer (optional)</Label>
                  <Input id="promo-per-customer" type="number" min="1" step="1" disabled={saving} placeholder="Unlimited" value={form.perCustomerLimit} onChange={(event) => set("perCustomerLimit", event.target.value)} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="promo-start">Starts (optional)</Label>
                  <Input id="promo-start" type="datetime-local" disabled={saving} value={form.startsAt} onChange={(event) => set("startsAt", event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="promo-end">Ends (optional)</Label>
                  <Input id="promo-end" type="datetime-local" disabled={saving} value={form.endsAt} onChange={(event) => set("endsAt", event.target.value)} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Uses are counted from orders that are not cancelled or refunded. Leave dates empty for a code that is always on.</p>

              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={form.isActive} disabled={saving} onChange={(event) => set("isActive", event.target.checked)} />
                Active — customers can use this code
              </label>

              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                  {saving ? "Saving..." : "Save Code"}
                </Button>
                <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TicketPercent className="size-5" /> All Codes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && !promos.length ? (
            <p role="status" className="py-10 text-center text-muted-foreground">
              <Loader2 className="mr-2 inline size-5 animate-spin" /> Loading promo codes...
            </p>
          ) : promos.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">No promo codes yet. Create one to run a promotion.</p>
          ) : (
            <ul className="space-y-3">
              {promos.map((promo) => {
                const state = stateOf(promo);
                const rules = [
                  promo.minSubtotal > 0 ? `min ${money(promo.minSubtotal)}` : null,
                  promo.maxDiscount !== null ? `up to ${money(promo.maxDiscount)}` : null,
                  promo.perCustomerLimit !== null ? `${promo.perCustomerLimit}× per customer` : null,
                  promo.startsAt ? `from ${shortDate(promo.startsAt)}` : null,
                  promo.endsAt ? `until ${shortDate(promo.endsAt)}` : null,
                ].filter(Boolean);
                return (
                  <li key={promo.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-dashed px-2 py-0.5 font-mono text-sm font-bold tracking-wider">{promo.code}</span>
                        <span className="font-semibold">{promoLabel(promo)}</span>
                        <Badge variant={state.variant}>{state.label}</Badge>
                      </div>
                      {promo.description && <p className="mt-1 text-sm text-muted-foreground">{promo.description}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Used {promo.used}
                        {promo.usageLimit !== null ? ` / ${promo.usageLimit}` : ""}
                        {rules.length ? ` · ${rules.join(" · ")}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={editing !== null} onClick={() => open(promo)}>
                        <Pencil className="mr-1 size-4" />Edit
                      </Button>
                      <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" disabled={editing !== null} onClick={() => remove(promo)}>
                        <Trash2 className="mr-1 size-4" />Delete
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
