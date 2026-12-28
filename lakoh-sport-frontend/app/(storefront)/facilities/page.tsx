"use client";
// HALAMAN TEMPAHAN PADANG: pilih padang, tarikh, jam mula dan tempoh, kemudian bayar.

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
  Sunrise,
  Timer,
  Navigation,
  Trophy,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BOOKING_DAYS_AHEAD,
  closureCovers,
  facilityMoney,
  facilityRequest,
  facilityTime,
  malaysiaDate,
  type Closure,
  type DayAvailability,
  type DayStatus,
  type Facility,
  type FacilityBooking,
  type PublicFacility,
} from "@/lib/api/facilities";
import { DayStatusBadge, DayStatusPanel } from "@/components/facilities/day-status";
import { ClosureNotice } from "@/components/facilities/closure-notice";
import { directionsUrl, mapEmbedUrl } from "@/lib/maps";
import { cn } from "@/lib/utils";
import { requireLogin } from "@/lib/login-gate";
import { MatchCountdown } from "@/components/facilities/match-countdown";
import { MatchFields } from "@/components/facilities/match-fields";
import type { MatchDetails } from "@/lib/api/facilities";

type Slot = DayAvailability["slots"][number];

const DATE_STRIP_DAYS = 14;
// Last day offered in the date picker: today + 29 more days = 30 days.
const MAX_DAYS_AHEAD = BOOKING_DAYS_AHEAD - 1;

/** "8 PM", "12 AM". */
// shortHour dan clockHour: format jam untuk butang slot, contoh 20 -> "8 PM" dan "8:00 PM".
const shortHour = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`;
/** "8:00 PM". */
const clockHour = (hour: number) => `${hour % 12 || 12}:00 ${hour % 24 < 12 ? "AM" : "PM"}`;

/** A YYYY-MM-DD date in Malaysia, formatted for people. */
// FUNGSI: dayParts - pecahkan tarikh kepada hari, nombor tarikh dan bulan untuk kalendar pilihan tarikh.
function dayParts(date: string) {
  const value = new Date(`${date}T12:00:00+08:00`);
  const format = (options: Intl.DateTimeFormatOptions) => value.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", ...options });
  return { weekday: format({ weekday: "short" }), day: format({ day: "numeric" }), month: format({ month: "short" }), long: format({ dateStyle: "full" }) };
}

const PERIODS = [
  { label: "Morning", icon: Sunrise, from: 0, to: 12 },
  { label: "Afternoon", icon: Sun, from: 12, to: 18 },
  { label: "Evening", icon: Moon, from: 18, to: 25 },
];

/** Top view of a football pitch, used as the artwork for each facility. */
// KOMPONEN: PitchArt - lukisan SVG padang bola pada kad padang.
function PitchArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" aria-hidden className={className} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="pitch-grass" x1="0" x2="1">
          <stop offset="0" stopColor="#0f5132" />
          <stop offset="1" stopColor="#166b43" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#pitch-grass)" />
      {Array.from({ length: 8 }, (_, index) => (
        <rect key={index} x={index * 40} width="20" height="180" fill="#ffffff" opacity="0.04" />
      ))}
      <g fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2">
        <rect x="16" y="14" width="288" height="152" rx="2" />
        <line x1="160" y1="14" x2="160" y2="166" />
        <circle cx="160" cy="90" r="24" />
        <rect x="16" y="52" width="40" height="76" />
        <rect x="264" y="52" width="40" height="76" />
        <rect x="16" y="72" width="14" height="36" />
        <rect x="290" y="72" width="14" height="36" />
      </g>
      <circle cx="160" cy="90" r="2.5" fill="#ffffff" fillOpacity="0.7" />
    </svg>
  );
}

// Panel tempahan untuk satu padang (kalendar dan slot masa).
/**
 * KOMPONEN: BookingPanel (TEMPAH PADANG)
 * LANGKAH PADA SKRIN: 1 pilih tarikh (hingga 30 hari) -> 2 tempoh (1 hingga 4 jam) -> 3 jam mula ->
 *   nama pasukan (pilihan) -> Reserve & pay.
 * Slot yang sudah diambil, sudah lepas, atau hari tutup dipaparkan tetapi tidak boleh dipilih.
 * Kekosongan diambil daripada server (GET /api/facilities/:id/availability) setiap kali tarikh berubah.
 */
function BookingPanel({ facility, closures }: { facility: Facility; closures: Closure[] }) {
  const [date, setDate] = useState(malaysiaDate());
  const [hours, setHours] = useState(1);
  const [start, setStart] = useState<number | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [day, setDay] = useState<{ status: DayStatus; closure: Closure | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<FacilityBooking | null>(null);
  const [notes, setNotes] = useState("");
  const [match, setMatch] = useState<MatchDetails>({ homeTeam: "", awayTeam: "" });
  const [refresh, setRefresh] = useState(0);

  // Muat slot kosong setiap kali tarikh ditukar.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await facilityRequest<{ data: DayAvailability }>(
          `/facilities/${facility.id}/availability?date=${encodeURIComponent(date)}`,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setSlots(result.data.slots);
          setDay({ status: result.data.status, closure: result.data.closure });
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load availability");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [date, facility.id, refresh]);

  const strip = useMemo(() => Array.from({ length: DATE_STRIP_DAYS }, (_, index) => malaysiaDate(index)), []);
  const fits = (hour: number) =>
    Array.from({ length: hours }, (_, index) => hour + index).every((value) => slots.some((slot) => slot.hour === value && slot.available));
  const freeCount = slots.filter((slot) => slot.available).length;
  const total = Number(facility.hourlyRate) * hours;

  // FUNGSI: pickDate - tukar tarikh yang dipilih dan kosongkan jam mula (kekosongan dimuat semula).
  function pickDate(next: string) {
    if (next === date) return;
    setDate(next);
    setStart(null);
    setError("");
    setLoading(true);
  }

  // Hantar tempahan ke backend, kemudian buka halaman bayaran Stripe.
  /**
   * FUNGSI: book
   * APA: Hantar tempahan ke server (POST /api/facility-bookings). Server menahan slot selama 15 minit.
   * Berjaya -> tunjuk ringkasan tempahan dengan butang bayar. Gagal (contoh slot baru diambil orang lain) ->
   *   tunjuk mesej, kosongkan pilihan jam dan muat semula kekosongan.
   */
  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || start === null) return;
    if (!requireLogin("book a pitch")) return;
    setSaving(true);
    setError("");
    try {
      const result = await facilityRequest<{ data: FacilityBooking }>(
        "/facility-bookings",
        { method: "POST", body: JSON.stringify({ facilityId: facility.id, date, startHour: start, hours, notes, homeTeam: match.homeTeam.trim(), awayTeam: match.awayTeam.trim() }) },
        "customer"
      );
      setBooking(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
      setStart(null);
      setLoading(true);
      setRefresh((value) => value + 1);
    } finally {
      setSaving(false);
    }
  }

  if (booking) {
    return (
      <div role="status" className="overflow-hidden rounded-3xl border bg-card shadow-sm">
        <div className="bg-stadium flex items-center gap-4 p-6 sm:p-8">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground">
            <CheckCircle2 className="size-7" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand">Slot reserved</p>
            <h3 className="text-display text-3xl font-extrabold sm:text-4xl">See you on the pitch!</h3>
          </div>
        </div>
        <div className="grid gap-6 p-6 sm:grid-cols-2 sm:p-8">
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="break-all font-mono font-semibold">{booking.reference}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pitch</dt>
              <dd className="font-medium">{booking.facilityName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Time</dt>
              <dd className="font-medium">
                {facilityTime(booking.startsAt)} – {new Date(booking.endsAt).toLocaleTimeString("en-MY", { timeZone: "Asia/Kuala_Lumpur", timeStyle: "short" })}
              </dd>
            </div>
            {booking.homeTeam && (
              <div>
                <dt className="text-muted-foreground">Match</dt>
                <dd className="font-medium">
                  {booking.homeTeam} vs {booking.awayTeam || "opponent to be announced"}
                </dd>
              </div>
            )}
            <div className="pt-1">
              <MatchCountdown startsAt={booking.startsAt} endsAt={booking.endsAt} />
            </div>
          </dl>
          <div className="space-y-4 rounded-2xl bg-muted/60 p-5">
            <p className="flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">To pay</span>
              <span className="font-heading text-3xl font-bold">{facilityMoney(booking.total)}</span>
            </p>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Timer className="mt-0.5 size-4 shrink-0 text-brand-strong" />
              Your time is held for 15 minutes. Pay from My Bookings to confirm it, otherwise the slot is released.
            </p>
            <Button variant="brand" size="lg" className="w-full" nativeButton={false} render={<Link href="/profile/bookings" />}>
              <CreditCard className="size-4" /> Pay in My Bookings
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={book} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-7">
        {/* Date */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="flex items-center gap-2 font-heading text-xl font-bold uppercase">
              <span className="flex size-7 items-center justify-center rounded-full bg-ink text-sm text-brand">1</span> Pick a date
            </h3>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarDays className="size-4" />
              <span className="sr-only">Other date</span>
              <input
                type="date"
                min={malaysiaDate()}
                max={malaysiaDate(MAX_DAYS_AHEAD)}
                value={date}
                disabled={saving}
                onChange={(event) => event.target.value && pickDate(event.target.value)}
                className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
              />
            </label>
          </div>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {strip.map((stripDay, index) => {
              const parts = dayParts(stripDay);
              const active = stripDay === date;
              // Closed days stay clickable so the reason can be read, but are marked.
              const closed = closures.find((closure) => closureCovers(closure, stripDay, facility.id));
              return (
                <button
                  key={stripDay}
                  type="button"
                  disabled={saving}
                  aria-pressed={active}
                  aria-label={`${parts.long}${closed ? ` – ${closed.kind === "MAINTENANCE" ? "under maintenance" : "closed"}: ${closed.title}` : ""}`}
                  title={closed ? closed.title : undefined}
                  onClick={() => pickDate(stripDay)}
                  className={cn(
                    "relative flex w-16 shrink-0 flex-col items-center rounded-2xl border py-2.5 transition-colors",
                    active ? "border-ink bg-ink text-ink-foreground shadow-md" : "hover:border-foreground/30 hover:bg-muted/60",
                    closed && !active && "border-dashed bg-muted/50 text-muted-foreground"
                  )}
                >
                  <span className={cn("text-[11px] font-semibold uppercase", active ? "text-brand" : "text-muted-foreground")}>
                    {index === 0 ? "Today" : parts.weekday}
                  </span>
                  <span className={cn("font-heading text-2xl font-bold leading-tight", closed && !active && "line-through decoration-2 opacity-60")}>{parts.day}</span>
                  {closed ? (
                    <span className={cn("text-[10px] font-bold uppercase", closed.kind === "MAINTENANCE" ? "text-orange-600 dark:text-orange-400" : "text-red-600 dark:text-red-400")}>
                      {closed.kind === "MAINTENANCE" ? "Maint." : "Closed"}
                    </span>
                  ) : (
                    <span className={cn("text-[11px]", active ? "text-ink-muted" : "text-muted-foreground")}>{parts.month}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Duration */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-xl font-bold uppercase">
            <span className="flex size-7 items-center justify-center rounded-full bg-ink text-sm text-brand">2</span> How long?
          </h3>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Duration">
            {[1, 2, 3, 4].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={hours === value}
                disabled={saving}
                onClick={() => {
                  setHours(value);
                  setStart(null);
                }}
                className={cn(
                  "rounded-xl border py-2.5 text-sm font-semibold transition-colors",
                  hours === value ? "border-brand-strong bg-brand text-brand-foreground" : "hover:bg-muted/60"
                )}
              >
                {value} hr{value > 1 ? "s" : ""}
              </button>
            ))}
          </div>
        </section>

        {/* Time */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="flex items-center gap-2 font-heading text-xl font-bold uppercase">
              <span className="flex size-7 items-center justify-center rounded-full bg-ink text-sm text-brand">3</span> Start time
            </h3>
            {!loading && day && (
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <DayStatusBadge status={day.status} />
                {day.status === "AVAILABLE" && `${freeCount} free hour${freeCount === 1 ? "" : "s"} · `}
                {dayParts(date).long}
              </p>
            )}
          </div>
          {!loading && day && day.status !== "AVAILABLE" && <DayStatusPanel status={day.status} closure={day.closure} freeHours={freeCount} />}
          {loading ? (
            <p role="status" className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 inline size-4 animate-spin" />
              Checking availability...
            </p>
          ) : !slots.length ? (
            <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">No times on this day.</p>
          ) : day?.closure ? null : (
            <div className="space-y-4">
              {PERIODS.map((period) => {
                const list = slots.filter((slot) => slot.hour >= period.from && slot.hour < period.to);
                if (!list.length) return null;
                return (
                  <div key={period.label}>
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <period.icon className="size-3.5" /> {period.label}
                    </p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
                      {list.map((slot) => {
                        const selected = start === slot.hour;
                        const inRange = start !== null && slot.hour > start && slot.hour < start + hours;
                        const ok = fits(slot.hour);
                        return (
                          <button
                            key={slot.hour}
                            type="button"
                            aria-pressed={selected}
                            disabled={saving || !ok}
                            onClick={() => setStart(slot.hour)}
                            aria-label={`${shortHour(slot.hour)}${slot.state === "booked" ? ", booked" : slot.state === "past" ? ", passed" : !ok ? `, not free for ${hours} hours` : ""}`}
                            title={slot.state === "booked" ? "Already booked" : slot.state === "past" ? "This time has passed" : !ok ? `Not free for ${hours} hours from here` : undefined}
                            className={cn(
                              "flex flex-col items-center justify-center rounded-xl border py-2 text-sm font-semibold transition-colors",
                              selected && "border-ink bg-ink text-brand shadow-md",
                              inRange && "border-ink/40 bg-ink/10",
                              !selected && !inRange && ok && "hover:border-brand-strong hover:bg-brand/10",
                              slot.state === "booked" && "cursor-not-allowed border-transparent bg-muted text-muted-foreground",
                              slot.state === "past" && "cursor-not-allowed border-dashed text-muted-foreground/50",
                              slot.available && !ok && "cursor-not-allowed text-muted-foreground opacity-50"
                            )}
                          >
                            <span className={cn(slot.state === "booked" && "line-through decoration-1")}>{shortHour(slot.hour)}</span>
                            {slot.state === "booked" && <span className="text-[10px] font-medium uppercase leading-none tracking-wide">Booked</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded border" /> Free
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded bg-ink" /> Your time
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded bg-muted" /> Booked
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded border border-dashed" /> Passed
                </span>
                <span>Malaysia time · up to {BOOKING_DAYS_AHEAD} days ahead</span>
              </p>
            </div>
          )}
        </section>

        <MatchFields id={`match-${facility.id}`} value={match} onChange={setMatch} disabled={saving} />

        <div className="space-y-2">
          <Label htmlFor={`notes-${facility.id}`}>Notes (optional)</Label>
          <Input
            id={`notes-${facility.id}`}
            maxLength={500}
            value={notes}
            disabled={saving}
            placeholder="A note for the facility"
            onChange={(event) => setNotes(event.target.value)}
            className="h-10"
          />
        </div>
      </div>

      {/* Summary */}
      <aside className="space-y-4 lg:sticky lg:top-24">
        <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
          <div className="relative h-24">
            <PitchArt className="absolute inset-0 size-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <p className="absolute bottom-3 left-4 right-4 truncate font-heading text-2xl font-bold uppercase text-white">{facility.name}</p>
          </div>
          <dl className="space-y-3 p-5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="text-right font-medium">{dayParts(date).long}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Time</dt>
              <dd className="text-right font-medium">{start === null ? "Choose a start time" : `${clockHour(start)} – ${clockHour(start + hours)}`}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Duration</dt>
              <dd className="font-medium">
                {hours} hour{hours > 1 ? "s" : ""} × {facilityMoney(facility.hourlyRate)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t pt-3">
              <dt className="font-semibold">Total</dt>
              <dd className="font-heading text-3xl font-bold">{facilityMoney(total)}</dd>
            </div>
          </dl>
          <div className="space-y-3 px-5 pb-5">
            {error && (
              <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
                {error}{" "}
                {error.includes("sign in") && (
                  <Link className="font-medium underline" href={`/login?redirect=${encodeURIComponent("/facilities")}`}>
                    Sign in
                  </Link>
                )}
              </p>
            )}
            <Button variant="brand" size="lg" className="h-12 w-full text-base" type="submit" disabled={saving || loading || start === null || !fits(start)}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <CalendarCheck className="size-4" />}
              {saving ? "Reserving..." : "Reserve & pay"}
            </Button>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-strong" />
              Secure payment by card or QR with Stripe. Your slot is held for 15 minutes while you pay.
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}

/**
 * "Find us": every place the pitches are (pitches at the same address are
 * grouped), with directions, and a Google map of the chosen place.
 */
// Peta lokasi padang.
// KOMPONEN: LocationMap - peta Google bagi lokasi padang.
function LocationMap({ facilities }: { facilities: Facility[] }) {
  const places = useMemo(() => {
    const byAddress = new Map<string, string[]>();
    for (const facility of facilities) {
      const address = facility.location.trim();
      byAddress.set(address, [...(byAddress.get(address) ?? []), facility.name]);
    }
    return [...byAddress].map(([address, names]) => ({ address, names }));
  }, [facilities]);
  const [chosen, setChosen] = useState(0);
  const place = places[Math.min(chosen, places.length - 1)];
  if (!place) return null;

  return (
    <section id="location" className="scroll-mt-24 space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Find us</p>
        <h2 className="text-display text-4xl font-extrabold">Location</h2>
      </div>
      <div className="grid overflow-hidden rounded-3xl border bg-card shadow-sm lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="border-b lg:border-b-0 lg:border-r">
          <p className="border-b px-5 py-4 text-sm font-semibold">All locations ({places.length})</p>
          <ul className="max-h-[420px] divide-y overflow-y-auto">
            {places.map((item, index) => {
              const active = item === place;
              return (
                <li key={item.address} className={cn("flex items-start gap-3 px-5 py-4 transition-colors", active ? "bg-brand/10" : "hover:bg-muted/50")}>
                  <button type="button" onClick={() => setChosen(index)} aria-pressed={active} className="min-w-0 flex-1 text-left">
                    <span className="block font-heading text-lg font-bold uppercase leading-tight">{item.names.join(" · ")}</span>
                    <span className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-brand-strong" />
                      <span className="whitespace-pre-line">{item.address}</span>
                    </span>
                  </button>
                  <a
                    href={directionsUrl(item.address)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Directions to ${item.names.join(", ")}`}
                    title="Get directions"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-background text-brand-strong transition-colors hover:border-brand-strong hover:bg-brand/10"
                  >
                    <Navigation className="size-4" />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="relative h-[320px] bg-muted sm:h-[380px] lg:h-auto lg:min-h-[380px]">
          <iframe
            key={place.address}
            title={`Map of ${place.names.join(", ")}`}
            src={mapEmbedUrl(place.address)}
            className="absolute inset-0 size-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { icon: MapPin, title: "Choose a pitch", text: "Pick the pitch that suits your team." },
  { icon: Clock, title: "Pick your time", text: "See live availability and book 1–4 hours." },
  { icon: CreditCard, title: "Pay to confirm", text: "Pay by card or QR and you're in." },
];

// Komponen utama halaman padang.
// HALAMAN /facilities - senarai padang, panel tempahan bagi padang yang dipilih, dan peta lokasi.
export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<PublicFacility[]>([]);
  const [closures, setClosures] = useState<Closure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  // Muat senarai padang dan hari tutup.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const [result, closed] = await Promise.all([
          facilityRequest<{ data: PublicFacility[] }>("/facilities", { signal: controller.signal }),
          // Closures are extra information: the page still works without them.
          facilityRequest<{ data: Closure[] }>("/facilities/closures", { signal: controller.signal }).catch(() => ({ data: [] as Closure[] })),
        ]);
        if (!controller.signal.aborted) {
          setFacilities(result.data);
          setClosures(closed.data);
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load facilities");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);

  // With a single pitch, go straight to booking it.
  const selectedId = picked ?? (facilities.length === 1 ? facilities[0].id : null);
  const selected = facilities.find((facility) => facility.id === selectedId) ?? null;
  const cheapest = facilities.length ? Math.min(...facilities.map((facility) => Number(facility.hourlyRate))) : null;

  // FUNGSI: choose - pilih padang dan skrol ke panel tempahan.
  function choose(id: number) {
    setPicked(id);
    requestAnimationFrame(() => document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <main className="min-h-screen">
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-ink-foreground">
        {/* Floodlit stadium, darkened on the left and bottom so the text stays readable. */}
        <Image src="/images/arena-night.webp" alt="" fill loading="eager" fetchPriority="high" sizes="100vw" className="pointer-events-none object-cover object-[center_60%]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-ink/20" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-ink/30" />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:py-16 lg:px-8">
          <p className="mb-3 flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
            <span aria-hidden className="h-[3px] w-10 bg-brand" />
            Lakoh Arena
          </p>
          <h1 className="text-display max-w-2xl text-5xl font-extrabold leading-[0.95] sm:text-7xl">
            Book the pitch.
            <br />
            <span className="text-brand">Bring the squad.</span>
          </h1>
          <p className="mt-5 max-w-lg text-ink-muted">
            Live availability, instant reservation and online payment. Pick your time and get your team on the pitch.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button
              variant="brand"
              size="lg"
              className="h-11 px-5"
              onClick={() => document.getElementById("pitches")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              Book a pitch <ArrowRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="h-11 border-white/20 bg-transparent px-5 text-ink-foreground hover:bg-white/10 hover:text-ink-foreground"
              nativeButton={false}
              render={<Link href="/profile/bookings" />}
            >
              <CalendarDays className="size-4" /> My bookings
            </Button>
          </div>
          {!loading && facilities.length > 0 && (
            <dl className="mt-10 grid max-w-xl grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/5 backdrop-blur">
              <div className="p-4">
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">Pitches</dt>
                <dd className="font-heading text-3xl font-bold">{facilities.length}</dd>
              </div>
              <div className="p-4">
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">From</dt>
                <dd className="font-heading text-3xl font-bold">
                  {cheapest !== null ? facilityMoney(cheapest).replace(/\.00$/, "") : "—"}
                  <span className="text-sm font-normal text-ink-muted">/hr</span>
                </dd>
              </div>
              <div className="p-4">
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">Book ahead</dt>
                <dd className="font-heading text-3xl font-bold">{BOOKING_DAYS_AHEAD} days</dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 lg:px-8 lg:py-14">
        {/* How it works */}
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-sm">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-strong">
                <step.icon className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  <span className="text-muted-foreground">{index + 1}.</span> {step.title}
                </p>
                <p className="text-xs text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <ClosureNotice closures={closures} />

        {/* Pitches */}
        <section id="pitches" className="scroll-mt-24 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Our facilities</p>
            <h2 className="text-display text-4xl font-extrabold">Choose your pitch</h2>
          </div>

          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-destructive/30 p-5 text-destructive">
              {error}
              <Button
                variant="outline"
                onClick={() => {
                  setError("");
                  setLoading(true);
                  setRefresh((value) => value + 1);
                }}
              >
                Retry
              </Button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-80 animate-pulse rounded-3xl bg-muted" />
              ))}
            </div>
          ) : !error && facilities.length === 0 ? (
            <div className="rounded-3xl border border-dashed bg-card p-12 text-center">
              <Trophy className="mx-auto mb-4 size-10 text-muted-foreground" />
              <h3 className="text-xl font-semibold">No facilities available yet</h3>
              <p className="mt-2 text-muted-foreground">Please check back soon for available football pitches.</p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {facilities.map((facility) => {
                const active = facility.id === selectedId;
                return (
                  <article
                    key={facility.id}
                    className={cn(
                      "group flex flex-col overflow-hidden rounded-3xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg",
                      active && "border-brand-strong ring-2 ring-brand-strong"
                    )}
                  >
                    <div className="relative h-40">
                      <PitchArt className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0" />
                      <span className="absolute right-3 top-3 rounded-full bg-ink/85 px-3 py-1 text-sm font-bold text-brand backdrop-blur">
                        {facilityMoney(facility.hourlyRate)}
                        <span className="text-xs font-normal text-ink-muted">/hr</span>
                      </span>
                      {active && (
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-brand-foreground">
                          <CheckCircle2 className="size-3.5" /> Selected
                        </span>
                      )}
                      <h3 className="absolute bottom-3 left-4 right-4 font-heading text-2xl font-bold uppercase leading-tight text-white">
                        {facility.name}
                      </h3>
                    </div>
                    <div className="flex flex-1 flex-col gap-4 p-5">
                      {facility.description && (
                        <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{facility.description}</p>
                      )}
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-start gap-2">
                          <MapPin className="mt-0.5 size-4 shrink-0 text-brand-strong" />
                          <span>{facility.location}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Clock className="size-4 shrink-0 text-brand-strong" />
                          {clockHour(facility.opensAt)} – {clockHour(facility.closesAt)} daily
                        </li>
                        <li className="flex items-center gap-2">
                          <Users className="size-4 shrink-0 text-brand-strong" />
                          Book 1–4 hours per session
                        </li>
                        {facility.today && (
                          <li className="flex flex-wrap items-center gap-2 border-t pt-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Today</span>
                            <DayStatusBadge status={facility.today.status} />
                            {facility.today.closure && <span className="text-xs text-muted-foreground">{facility.today.closure.title}</span>}
                          </li>
                        )}
                      </ul>
                      <Button
                        variant={active ? "default" : "brand"}
                        size="lg"
                        className="mt-auto w-full"
                        aria-pressed={active}
                        onClick={() => choose(facility.id)}
                      >
                        {active ? "Booking this pitch" : "Book this pitch"} <ArrowRight className="size-4" />
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Booking */}
        {selected && (
          <section id="book" className="scroll-mt-24 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Book</p>
              <h2 className="text-display text-4xl font-extrabold">Pick your time</h2>
            </div>
            <BookingPanel key={selected.id} facility={selected} closures={closures} />
          </section>
        )}

        {/* Location */}
        {!loading && facilities.length > 0 && <LocationMap facilities={facilities} />}
      </div>
    </main>
  );
}
