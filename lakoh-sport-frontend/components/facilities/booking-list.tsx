"use client";
// SENARAI TEMPAHAN PADANG (dikongsi pelanggan dan Office): bayar, semak bayaran, batal.
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Loader2, RefreshCw } from "lucide-react";
import { checkedCheckoutUrl } from "@/lib/api/stripe-payment";
import { methodLabel, PaymentMethodPicker, usePaymentChoice } from "@/components/payments/payment-methods";
import { facilityRequest, facilityMoney, facilityTime, matchDetailsOf, type FacilityBooking, type BookingList, type MatchDetails } from "@/lib/api/facilities";
import { MatchCountdown } from "@/components/facilities/match-countdown";
import { MatchFields } from "@/components/facilities/match-fields";
import { useAdminRole } from "@/components/auth/admin-guard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

// Komponen senarai tempahan.
export function BookingListView({ admin = false }: { admin?: boolean }) {
  // Office: only Admins manage pitches, cancel bookings and record refunds.
  const role = useAdminRole();
  const fullAdmin = admin && role === "ADMIN";
  const [data, setData] = useState<BookingList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [action, setAction] = useState<{ booking: FacilityBooking; type: "CANCEL" | "COMPLETE" | "RECORD_REFUND" | "HIDE_FROM_HOME" } | null>(null);
  // Customer: editing the match details (teams, home page) of a booking.
  const [editMatch, setEditMatch] = useState<{ booking: FacilityBooking; value: MatchDetails } | null>(null);
  const [matchError, setMatchError] = useState("");
  async function saveMatch() {
    if (!editMatch || busy) return;
    setBusy(true); setMatchError("");
    try {
      const { homeTeam, awayTeam } = editMatch.value;
      const result = await facilityRequest<{ data: FacilityBooking }>(`/facility-bookings/${editMatch.booking.id}/match`, { method: "PATCH", body: JSON.stringify({ homeTeam: homeTeam.trim(), awayTeam: awayTeam.trim() }) }, "customer");
      setData(current => current ? { ...current, data: current.data.map(item => item.id === result.data.id ? result.data : item) } : current);
      setEditMatch(null); setNotice("Match details saved.");
    } catch (err) { setMatchError(err instanceof Error ? err.message : "Unable to save the match details"); }
    finally { setBusy(false); }
  }
  const [actionError, setActionError] = useState("");
  // Customer: choosing card or QR before going to Stripe.
  const [payFor, setPayFor] = useState<FacilityBooking | null>(null);
  const payment = usePaymentChoice(null);
  // Muat senarai tempahan.
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let firstLoad = true;
    async function load() {
      try {
        if (!admin && firstLoad) {
          firstLoad = false;
          const query = new URLSearchParams(window.location.search);
          const bookingId = Number(query.get("bookingId") || sessionStorage.getItem("facilityPaymentBookingId"));
          if (query.get("returned") === "1" && Number.isSafeInteger(bookingId) && bookingId > 0) {
            try {
              const verified = await facilityRequest<{ data: FacilityBooking }>(`/facility-bookings/${bookingId}/payments/stripe/verify`, { method: "POST", signal: controller.signal }, "customer");
              if (!controller.signal.aborted) {
                setNotice(verified.data.paymentStatus === "PAID" ? "Payment verified. Your booking status has been updated." : "Payment is not confirmed yet. Use Check Payment to verify again.");
                window.history.replaceState(null, "", window.location.pathname);
                sessionStorage.removeItem("facilityPaymentBookingId");
              }
            } catch {
              if (!controller.signal.aborted) setNotice("Automatic verification could not finish. Use Check Payment on your booking.");
            }
          }
        }
        const result = await facilityRequest<BookingList>(`${admin ? "/admin" : ""}/facility-bookings?page=${page}${admin && status ? `&status=${status}` : ""}`, { signal: controller.signal }, admin ? "admin" : "customer");
        if (!controller.signal.aborted) { setData(result); setNow(Date.now()); setError(""); }
      } catch(err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load bookings"); }
      finally { if (!controller.signal.aborted) { setLoading(false); timer = setTimeout(() => void load(), 10000); } }
    }
    void load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [admin, page, status, refresh]);
  // Bayar tempahan melalui Stripe.
  async function pay(booking: FacilityBooking, method: string) {
    setBusy(true); setError("");
    try {
      const result = await facilityRequest<{ data: { paymentUrl: string } }>(`/facility-bookings/${booking.id}/payments/stripe`, { method: "POST", body: JSON.stringify({ method }) }, "customer");
      const url = checkedCheckoutUrl(result.data.paymentUrl);
      sessionStorage.setItem("facilityPaymentBookingId", String(booking.id));
      window.location.assign(url);
    } catch(err) { setError(err instanceof Error ? err.message : "Unable to start payment"); setPayFor(null); setBusy(false); }
  }
  // Semak semula status bayaran.
  async function checkPayment(booking: FacilityBooking) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await facilityRequest<{ data: FacilityBooking }>(`/facility-bookings/${booking.id}/payments/stripe/verify`, { method: "POST" }, "customer");
      setData(current => current ? { ...current, data: current.data.map(item => item.id === booking.id ? result.data : item) } : current);
      setRefresh(value => value + 1);
      setNotice(result.data.paymentStatus === "PAID" ? "Payment verified with Stripe. Your booking has been updated." : result.data.paymentStatus === "REFUNDED" ? "This booking has been refunded." : "The payment is not confirmed yet. Please check again shortly.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to verify payment"); }
    finally { setBusy(false); }
  }
  async function confirmAction() {
    if (!action || busy) return;
    setBusy(true); setActionError("");
    try {
      await facilityRequest(admin ? `/admin/facility-bookings/${action.booking.id}` : `/facility-bookings/${action.booking.id}/cancel`, { method: "PATCH", ...(admin ? { body: JSON.stringify({ action: action.type }) } : {}) }, admin ? "admin" : "customer");
      setAction(null); setNotice(action.type === "CANCEL" ? "Booking cancelled and the time released." : action.type === "RECORD_REFUND" ? "Refund recorded and reservation released." : action.type === "HIDE_FROM_HOME" ? "Match removed from the home page." : "Booking marked completed."); setRefresh(value => value + 1);
    } catch(err) { setActionError(err instanceof Error ? err.message : "Unable to update booking"); }
    finally { setBusy(false); }
  }
  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h1 className="text-2xl font-bold tracking-tight">{admin ? "Facility Bookings" : "My Football Bookings"}</h1><p className="mt-1 text-sm text-muted-foreground">{admin ? "Manage football reservations and verified online payments." : "View your reservations and pay for held bookings by card or QR."}</p></div><div className="flex gap-2">{(!admin || fullAdmin) && <Button variant="outline" nativeButton={false} render={<Link href={admin ? "/office/facilities" : "/facilities"} />}>{admin ? "Manage Facilities" : "Book a Pitch"}</Button>}<Button variant="outline" disabled={loading || busy} onClick={() => { setLoading(true); setRefresh(value => value + 1); }}><RefreshCw className="mr-2 size-4" />Refresh</Button></div></div>
    {notice && <p role="status" className="rounded-lg border bg-muted p-4 text-sm">{notice}</p>}
    {error && <div role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">{error}{!admin && <Link className="ml-2 underline" href="/login">Sign in</Link>}</div>}
    <Card><CardHeader className="flex flex-row items-center justify-between gap-4"><CardTitle className="flex items-center gap-2"><CalendarDays className="size-5" />{data?.pagination.total ?? 0} bookings</CardTitle>{admin && <select aria-label="Filter booking status" className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={event => { setStatus(event.target.value); setPage(1); setLoading(true); }}><option value="">All statuses</option>{["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED"].map(value => <option key={value}>{value}</option>)}</select>}</CardHeader><CardContent className="space-y-4">
      {loading ? <p role="status" className="py-10 text-center"><Loader2 className="mr-2 inline size-5 animate-spin" />Loading bookings...</p> : !data || data.data.length === 0 ? <p className="py-10 text-center text-muted-foreground">{error ? "Bookings could not be loaded." : "No bookings found."}</p> : data.data.map(booking => {
        const expired = booking.status === "PENDING" && new Date(booking.expiresAt).getTime() <= now;
        const effectiveStatus = expired ? "EXPIRED" : booking.status;
        const review = booking.paymentStatus === "PAID" && ["CANCELLED", "EXPIRED"].includes(effectiveStatus);
        return <article key={booking.id} className="space-y-4 rounded-xl border p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{booking.facilityName}</h2><p className="mt-1 text-sm text-muted-foreground">{booking.location}</p><p className="mt-2 break-all font-mono text-xs text-muted-foreground">{booking.reference}</p></div><div className="flex flex-wrap gap-2"><Badge variant={effectiveStatus === "CONFIRMED" || effectiveStatus === "COMPLETED" ? "default" : "secondary"}>{effectiveStatus}</Badge><Badge variant={booking.paymentStatus === "PAID" ? "default" : "outline"}>{booking.paymentStatus}</Badge></div></div>
          {admin && booking.customer && <p className="text-sm"><span className="font-medium">{booking.customer.name}</span> · {booking.customer.email}{booking.customer.phone && ` · ${booking.customer.phone}`}</p>}
          <div className="grid gap-3 text-sm sm:grid-cols-3"><div><p className="text-muted-foreground">Starts (MYT)</p><p className="mt-1 font-medium">{facilityTime(booking.startsAt)}</p></div><div><p className="text-muted-foreground">Ends (MYT)</p><p className="mt-1 font-medium">{facilityTime(booking.endsAt)}</p></div><div><p className="text-muted-foreground">Total</p><p className="mt-1 font-semibold">{facilityMoney(booking.total)}</p>{booking.paymentStatus === "PAID" && methodLabel(booking.paymentMethod) && <p className="text-xs text-muted-foreground">Paid by {methodLabel(booking.paymentMethod)}</p>}</div></div>
          {(booking.homeTeam || (["PENDING", "CONFIRMED"].includes(effectiveStatus) && new Date(booking.endsAt).getTime() > now)) && <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted/40 p-4">
            <div className="min-w-0">
              {booking.homeTeam ? <p className="font-heading text-lg font-bold uppercase">{booking.homeTeam} <span className="text-sm text-muted-foreground">vs</span> {booking.awayTeam || "TBA"}</p> : <p className="text-sm text-muted-foreground">No team names (optional)</p>}
              <p className="text-xs text-muted-foreground">{!booking.showOnHome ? "Taken off the home page by Lakoh Sport" : booking.paymentStatus === "PAID" && effectiveStatus === "CONFIRMED" ? "Shown on the home page" : "Shown on the home page once paid"}</p>
            </div>
            {["PENDING", "CONFIRMED"].includes(effectiveStatus) && <MatchCountdown startsAt={booking.startsAt} endsAt={booking.endsAt} />}
          </div>}
          {booking.notes && <p className="text-sm text-muted-foreground">Notes: {booking.notes}</p>}
          {effectiveStatus === "PENDING" && booking.paymentStatus === "UNPAID" && <p className="text-sm text-muted-foreground">Complete payment before {facilityTime(booking.expiresAt)}. The slot is only confirmed after verified payment.</p>}
          {review && <p role="status" className="rounded-lg bg-amber-500/10 p-3 text-sm">Payment received after the reservation was released. This booking is not confirmed. {admin && !fullAdmin ? "Ask an Admin to refund this payment." : admin ? "Contact the customer and refund the payment in the Stripe Dashboard." : "Please contact the facility for payment review or a refund."}</p>}
          <div className="flex flex-wrap gap-2">{!admin && ["PENDING", "CONFIRMED"].includes(effectiveStatus) && new Date(booking.endsAt).getTime() > now && <Button variant="outline" disabled={busy} onClick={() => { setMatchError(""); setEditMatch({ booking, value: matchDetailsOf(booking) }); }}>{booking.homeTeam ? "Edit match" : "Add match"}</Button>}{admin && booking.showOnHome && <Button variant="outline" disabled={busy} onClick={() => { setActionError(""); setAction({ booking, type: "HIDE_FROM_HOME" }); }}>Hide from home page</Button>}{!admin && booking.paymentUrl && booking.paymentStatus === "UNPAID" && <Button variant="outline" disabled={busy} onClick={() => void checkPayment(booking)}>{busy && <Loader2 className="mr-2 size-4 animate-spin" />}Check Payment</Button>}{fullAdmin && booking.paymentStatus === "PAID" && effectiveStatus !== "COMPLETED" && <Button variant="outline" disabled={busy} onClick={() => { setActionError(""); setAction({ booking, type: "RECORD_REFUND" }); }}>Record Refund</Button>}{!admin && effectiveStatus === "PENDING" && booking.paymentStatus === "UNPAID" && <Button disabled={busy} onClick={() => setPayFor(booking)}>Pay now</Button>}{["PENDING", "CONFIRMED"].includes(effectiveStatus) && booking.paymentStatus === "UNPAID" && (admin ? fullAdmin : new Date(booking.startsAt).getTime() > now) && <Button variant="outline" disabled={busy} onClick={() => { setActionError(""); setAction({ booking, type: "CANCEL" }); }}>Cancel Booking</Button>}{admin && effectiveStatus === "CONFIRMED" && booking.paymentStatus === "PAID" && new Date(booking.endsAt).getTime() <= now && <Button variant="outline" disabled={busy} onClick={() => { setActionError(""); setAction({ booking, type: "COMPLETE" }); }}>Mark Completed</Button>}</div>
        </article>;
      })}
      <div className="flex items-center justify-between border-t pt-4"><span className="text-sm text-muted-foreground">Page {page} of {data?.pagination.totalPages || 1}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={loading || busy || page <= 1} onClick={() => { setPage(page - 1); setLoading(true); }}>Previous</Button><Button variant="outline" size="sm" disabled={loading || busy || page >= (data?.pagination.totalPages || 1)} onClick={() => { setPage(page + 1); setLoading(true); }}>Next</Button></div></div>
    </CardContent></Card>
    <Dialog open={!!action} onOpenChange={open => { if (!open && !busy) setAction(null); }}><DialogContent><DialogHeader><DialogTitle>{action?.type === "CANCEL" ? "Cancel this booking?" : action?.type === "RECORD_REFUND" ? "Record a completed refund?" : action?.type === "HIDE_FROM_HOME" ? "Hide this match from the home page?" : "Complete this booking?"}</DialogTitle><DialogDescription>{action?.type === "CANCEL" ? "The reserved time will become available for another customer." : action?.type === "HIDE_FROM_HOME" ? "The booking stays as it is; only the home page listing is removed." : action?.type === "RECORD_REFUND" ? "Only confirm after you have refunded this payment in the Stripe Dashboard. This records the refund and releases the slot; it does not transfer money." : "Confirm that this paid football session has finished."}</DialogDescription></DialogHeader>{actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}<DialogFooter><Button variant="outline" disabled={busy} onClick={() => setAction(null)}>Go Back</Button><Button disabled={busy} onClick={() => void confirmAction()}>{busy ? "Updating..." : "Confirm"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!payFor} onOpenChange={open => { if (!open && !busy) setPayFor(null); }}><DialogContent><DialogHeader><DialogTitle>How would you like to pay?</DialogTitle><DialogDescription>{payFor ? `${payFor.reference} · ${facilityMoney(payFor.total)}. ` : ""}You will pay on Stripe&apos;s secure page.</DialogDescription></DialogHeader><PaymentMethodPicker methods={payment.methods} value={payment.method} onChange={payment.setMethod} className="sm:grid-cols-1" /><DialogFooter><Button variant="outline" disabled={busy} onClick={() => setPayFor(null)}>Go Back</Button><Button disabled={busy} onClick={() => { if (payFor) void pay(payFor, payment.method); }}>{busy && <Loader2 className="mr-2 size-4 animate-spin" />}{busy ? "Opening payment..." : "Continue to payment"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!editMatch} onOpenChange={open => { if (!open && !busy) setEditMatch(null); }}><DialogContent><DialogHeader><DialogTitle>Match details</DialogTitle><DialogDescription>Your team and the opponent are optional. Paid games are listed on the home page.</DialogDescription></DialogHeader>{editMatch && <MatchFields id={`edit-match-${editMatch.booking.id}`} value={editMatch.value} disabled={busy} onChange={value => setEditMatch(current => current ? { ...current, value } : current)} />}{matchError && <p role="alert" className="text-sm text-destructive">{matchError}</p>}<DialogFooter><Button variant="outline" disabled={busy} onClick={() => setEditMatch(null)}>Cancel</Button><Button disabled={busy} onClick={() => void saveMatch()}>{busy ? "Saving..." : "Save"}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
