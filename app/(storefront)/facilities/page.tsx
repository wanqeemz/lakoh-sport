"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock, Loader2, MapPin, Trophy } from "lucide-react";
import { facilityRequest, facilityMoney, hourLabel, malaysiaDate, type Facility, type FacilityBooking } from "@/lib/api/facilities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function BookingForm({ facility }: { facility: Facility }) {
  const [date, setDate] = useState(malaysiaDate());
  const [hours, setHours] = useState(1);
  const [start, setStart] = useState<number | null>(null);
  const [slots, setSlots] = useState<{ hour: number; available: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<FacilityBooking | null>(null);
  const [notes, setNotes] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try { const result = await facilityRequest<{ data: { slots: typeof slots } }>(`/facilities/${facility.id}/availability?date=${encodeURIComponent(date)}`, { signal: controller.signal }); if (!controller.signal.aborted) setSlots(result.data.slots); }
      catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load availability"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [date, facility.id, refresh]);
  const available = (hour: number) => Array.from({ length: hours }, (_, index) => hour + index).every(value => slots.some(slot => slot.hour === value && slot.available));
  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving || start === null) return;
    if (!localStorage.getItem("customerToken")) { setError("Please sign in before confirming your booking."); return; }
    setSaving(true); setError("");
    try {
      const result = await facilityRequest<{ data: FacilityBooking }>("/facility-bookings", { method: "POST", body: JSON.stringify({ facilityId: facility.id, date, startHour: start, hours, notes }) }, "customer");
      setBooking(result.data);
    } catch (err) { setError(err instanceof Error ? err.message : "Booking failed"); setStart(null); setLoading(true); setRefresh(value => value + 1); }
    finally { setSaving(false); }
  }
  if (booking) return <div className="space-y-4 rounded-xl border bg-primary/5 p-5" role="status"><h3 className="text-lg font-semibold">Your time is reserved for 15 minutes.</h3><p className="break-all text-sm">Reference: {booking.reference}</p><p className="text-sm">Complete your {facilityMoney(booking.total)} Billplz Sandbox payment from My Bookings to confirm your booking.</p><Button nativeButton={false} render={<Link href="/bookings" />}>View My Bookings</Button></div>;
  return <form onSubmit={book} className="space-y-5 border-t pt-5">
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`date-${facility.id}`}>Booking date</Label><Input id={`date-${facility.id}`} type="date" min={malaysiaDate()} max={malaysiaDate(89)} required value={date} disabled={saving} onChange={event => { setDate(event.target.value); setStart(null); setError(""); setLoading(true); }} /></div><div className="space-y-2"><Label htmlFor={`duration-${facility.id}`}>Duration</Label><select id={`duration-${facility.id}`} className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={hours} disabled={saving} onChange={event => { setHours(Number(event.target.value)); setStart(null); }}>{[1,2,3,4].map(hour => <option key={hour} value={hour}>{hour} hour{hour > 1 ? "s" : ""}</option>)}</select></div></div>
    <fieldset disabled={saving || loading}><legend className="mb-3 text-sm font-medium">Choose a start time · Malaysia time</legend>{loading ? <p role="status" className="text-sm"><Loader2 className="mr-2 inline size-4 animate-spin" />Checking availability...</p> : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{slots.map(slot => <Button key={slot.hour} type="button" variant={start === slot.hour ? "default" : "outline"} aria-pressed={start === slot.hour} disabled={!available(slot.hour)} onClick={() => setStart(slot.hour)}>{hourLabel(slot.hour)}</Button>)}</div>}<p className="mt-2 text-xs text-muted-foreground">Unavailable times are disabled. Select 1–4 consecutive hours, up to 90 days ahead.</p></fieldset>
    <div className="space-y-2"><Label htmlFor={`notes-${facility.id}`}>Notes (optional)</Label><Input id={`notes-${facility.id}`} maxLength={500} value={notes} disabled={saving} placeholder="Team name or a note for the facility" onChange={event => setNotes(event.target.value)} /></div>
    <div className="rounded-lg bg-muted/60 p-4"><p className="text-sm">Total <span className="float-right font-bold">{facilityMoney(Number(facility.hourlyRate) * hours)}</span></p><p className="mt-2 text-xs text-muted-foreground">Pay through Billplz Sandbox. Your slot is held for 15 minutes while you complete payment.</p></div>
    {error && <p role="alert" className="text-sm text-destructive">{error} {error.includes("sign in") && <Link className="underline" href="/login">Sign in</Link>}</p>}
    <Button className="w-full" type="submit" disabled={saving || loading || start === null || !available(start)}>{saving && <Loader2 className="mr-2 size-4 animate-spin" />}{saving ? "Confirming..." : "Reserve & Continue to Payment"}</Button>
  </form>;
}
export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { const controller = new AbortController(); async function load() { try { const result = await facilityRequest<{ data: Facility[] }>("/facilities", { signal: controller.signal }); if (!controller.signal.aborted) setFacilities(result.data); } catch(err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load facilities"); } finally { if (!controller.signal.aborted) setLoading(false); } } void load(); return () => controller.abort(); }, [refresh]);
  return <main className="min-h-screen bg-muted/20"><div className="mx-auto max-w-6xl space-y-8 px-4 py-10 lg:px-8"><div className="rounded-2xl border bg-gradient-to-br from-primary/10 to-background p-6 sm:p-10"><p className="mb-3 flex items-center gap-2 text-sm font-medium text-primary"><Trophy className="size-5" />Football at Lakoh Sport</p><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your next match starts here.</h1><p className="mt-3 max-w-xl text-muted-foreground">Find a pitch, choose your time and get your team together. Choose your slot and confirm with Billplz Sandbox.</p><Button className="mt-5" variant="outline" nativeButton={false} render={<Link href="/bookings" />}><CalendarDays className="mr-2 size-4" />My Bookings</Button></div>
    {error && <div role="alert" className="rounded-xl border p-5 text-destructive">{error}<Button className="ml-3" variant="outline" onClick={() => { setError(""); setLoading(true); setRefresh(value => value+1); }}>Retry</Button></div>}
    {loading ? <p role="status" className="py-12 text-center"><Loader2 className="mr-2 inline size-5 animate-spin" />Loading facilities...</p> : !error && facilities.length === 0 ? <div className="rounded-xl border bg-background p-12 text-center"><Trophy className="mx-auto mb-4 size-10 text-muted-foreground" /><h2 className="text-xl font-semibold">No facilities available yet</h2><p className="mt-2 text-muted-foreground">Please check back soon for available football pitches.</p></div> : <div className="grid items-start gap-6 lg:grid-cols-2">{facilities.map(facility => <Card key={facility.id}><CardHeader><div className="mb-3 flex h-24 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-600"><Trophy className="size-10" /></div><CardTitle className="text-xl">{facility.name}</CardTitle><p className="whitespace-pre-wrap text-sm text-muted-foreground">{facility.description}</p></CardHeader><CardContent className="space-y-4"><p className="flex items-center gap-2 text-sm"><MapPin className="size-4 shrink-0" />{facility.location}</p><p className="flex items-center gap-2 text-sm"><Clock className="size-4" />{hourLabel(facility.opensAt)} – {hourLabel(facility.closesAt)} daily</p><div className="flex items-center justify-between"><p className="text-xl font-bold">{facilityMoney(facility.hourlyRate)}<span className="text-sm font-normal text-muted-foreground"> / hour</span></p><Button variant="outline" onClick={() => setSelected(selected === facility.id ? null : facility.id)}>{selected === facility.id ? "Close" : "Check Availability"}</Button></div>{selected === facility.id && <BookingForm facility={facility} />}</CardContent></Card>)}</div>}
  </div></main>;
}
