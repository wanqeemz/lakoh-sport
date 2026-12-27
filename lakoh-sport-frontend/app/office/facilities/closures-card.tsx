"use client";
// KAD HARI TUTUP: Office tambah/padam cuti umum, penutupan dan penyelenggaraan padang.

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarX2, Loader2, Plus, Trash2, Wrench } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CLOSURE_KIND_LABEL,
  closureDates,
  facilityRequest,
  malaysiaDate,
  type Closure,
  type ClosureInput,
  type ClosureKind,
  type Facility,
} from "@/lib/api/facilities";

const EMPTY = (): ClosureInput & { note: string } => ({ title: "", kind: "HOLIDAY", facilityId: null, startDate: malaysiaDate(), endDate: malaysiaDate(), note: "" });

/**
 * Office > Facilities: public holidays, company closures and pitch maintenance.
 * Customers see them on the Facilities page and can't book those days; a
 * company-wide one is also announced at the top of the store.
 */
export function ClosuresCard({ facilities }: { facilities: Facility[] }) {
  const [closures, setClosures] = useState<Closure[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    facilityRequest<{ data: Closure[] }>("/admin/facilities/closures", { signal: controller.signal }, "admin")
      .then((result) => { setClosures(result.data); setLoadFailed(false); })
      .catch((err) => {
        if (!controller.signal.aborted) setLoadFailed(true);
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load closures");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  const set = <K extends keyof ReturnType<typeof EMPTY>>(key: K, value: ReturnType<typeof EMPTY>[K]) => setForm((current) => ({ ...current, [key]: value }));

  // Simpan penutupan baru.
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await facilityRequest<{ data: Closure }>(
        "/admin/facilities/closures",
        { method: "POST", body: JSON.stringify({ ...form, note: form.note.trim() || undefined }) },
        "admin"
      );
      const affected = result.data.affectedBookings ?? 0;
      setNotice(
        affected
          ? `Closure added. ${affected} booking${affected === 1 ? " was" : "s were"} already made for those days — check Facility Bookings and contact the customer${affected === 1 ? "" : "s"}.`
          : "Closure added. Customers can no longer book those days."
      );
      setAdding(false);
      setForm(EMPTY());
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add the closure");
    } finally {
      setSaving(false);
    }
  }

  // Padam penutupan.
  async function remove(closure: Closure) {
    if (!window.confirm(`Remove "${closure.title}"? Customers will be able to book those days again.`)) return;
    setError("");
    setNotice("");
    try {
      await facilityRequest(`/admin/facilities/closures/${closure.id}`, { method: "DELETE" }, "admin");
      setNotice("Closure removed.");
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove the closure");
    }
  }

  const today = malaysiaDate();

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <CalendarX2 className="size-5" /> Closures &amp; Holidays
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">Days with no bookings. Company-wide closures are also announced at the top of the store.</p>
        </div>
        {!adding && (
          <Button onClick={() => { setAdding(true); setError(""); setNotice(""); }}>
            <Plus className="mr-2 size-4" />Add Closure
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{notice}</p>}

        {adding && (
          <form onSubmit={save} className="space-y-4 rounded-xl border p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="closure-title">Name</Label>
                <Input id="closure-title" required minLength={2} maxLength={150} disabled={saving} placeholder="e.g. Hari Raya Aidilfitri" value={form.title} onChange={(event) => set("title", event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="closure-kind">Type</Label>
                <select
                  id="closure-kind"
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  disabled={saving}
                  value={form.kind}
                  onChange={(event) => {
                    const kind = event.target.value as ClosureKind;
                    setForm((current) => ({ ...current, kind, facilityId: kind === "MAINTENANCE" ? (current.facilityId ?? facilities[0]?.id ?? null) : current.facilityId }));
                  }}
                >
                  <option value="HOLIDAY">Public holiday</option>
                  <option value="CLOSED">Company closure</option>
                  <option value="MAINTENANCE">Pitch maintenance</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="closure-facility">Applies to</Label>
                <select
                  id="closure-facility"
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  disabled={saving}
                  value={form.facilityId ?? ""}
                  onChange={(event) => set("facilityId", event.target.value ? Number(event.target.value) : null)}
                >
                  {form.kind !== "MAINTENANCE" && <option value="">All of Lakoh Sport</option>}
                  {facilities.map((facility) => (
                    <option key={facility.id} value={facility.id}>{facility.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="closure-start">From</Label>
                <Input id="closure-start" type="date" required min={today} disabled={saving} value={form.startDate} onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value, endDate: current.endDate < event.target.value ? event.target.value : current.endDate }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="closure-end">Until (inclusive)</Label>
                <Input id="closure-end" type="date" required min={form.startDate} disabled={saving} value={form.endDate} onChange={(event) => set("endDate", event.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="closure-note">Message for customers (optional)</Label>
              <Input id="closure-note" maxLength={500} disabled={saving} placeholder="e.g. Selamat Hari Raya! Orders placed now are processed from 3 April." value={form.note} onChange={(event) => set("note", event.target.value)} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                {saving ? "Saving..." : "Save Closure"}
              </Button>
              <Button type="button" variant="outline" disabled={saving} onClick={() => { setAdding(false); setForm(EMPTY()); }}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {loading && !closures.length ? (
          <p role="status" className="py-6 text-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 inline size-4 animate-spin" />Loading closures...
          </p>
        ) : loadFailed ? (
          <p className="py-6 text-center text-sm text-muted-foreground">The closures could not be loaded. See the message above.</p>
        ) : closures.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No closures planned. Add public holidays and maintenance days here.</p>
        ) : (
          <ul className="space-y-2">
            {closures.map((closure) => {
              const past = closure.endDate < today;
              const current = closure.startDate <= today && !past;
              const Icon = closure.kind === "MAINTENANCE" ? Wrench : CalendarX2;
              return (
                <li key={closure.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${past ? "opacity-60" : ""}`}>
                  <div className="flex min-w-0 items-start gap-3">
                    <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {closure.title}
                        <Badge variant={current ? "destructive" : "secondary"}>{past ? "Finished" : current ? "Now" : "Upcoming"}</Badge>
                      </p>
                      <p className="text-sm">{closureDates(closure)}</p>
                      <p className="text-xs text-muted-foreground">
                        {CLOSURE_KIND_LABEL[closure.kind]} · {closure.facilityName ?? "All of Lakoh Sport"}
                        {closure.note ? ` · ${closure.note}` : ""}
                      </p>
                      {!past && (closure.affectedBookings ?? 0) > 0 && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="size-3.5" />
                          {closure.affectedBookings} booking{closure.affectedBookings === 1 ? "" : "s"} on these days —{" "}
                          <Link href="/office/facility-bookings" className="underline underline-offset-2">review</Link>
                        </p>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => remove(closure)}>
                    <Trash2 className="mr-1 size-4" />Remove
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
