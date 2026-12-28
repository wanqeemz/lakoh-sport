"use client";
// HALAMAN BAYARAN: pelanggan bayar pesanan melalui Stripe,
// dan status disemak semula selepas kembali dari Stripe.

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";

import { getMyOrder } from "@/lib/api/orders";
import { startStripePayment, verifyStripePayment, type PaymentCheck } from "@/lib/api/stripe-payment";
import type { Order } from "@/lib/types/order";

import { PaymentMethodPicker, usePaymentChoice } from "@/components/payments/payment-methods";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

// Komponen utama halaman bayaran.
/**
 * HALAMAN /payment/:orderId
 * DUA SITUASI:
 *   A. Sebelum bayar: tunjuk jumlah dan pilihan kaedah (kad atau QR). Tekan Pay -> handlePayment.
 *   B. Kembali dari Stripe (?returned=1&session_id=...): tanya server (verifyStripePayment) sama ada sudah dibayar.
 *      Dibayar -> mesej berjaya dan ke halaman pesanan. "processing" (kaedah tertangguh) -> semak semula setiap 5 saat.
 *      ?cancelled=1 -> pelanggan membatalkan di Stripe; boleh cuba lagi.
 * Halaman ini TIDAK menentukan status bayaran sendiri; ia hanya memaparkan apa yang server sahkan dengan Stripe.
 */
export default function PaymentPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const search = useSearchParams();
  // Cara bayar: dari checkout (?method=) atau dipilih di sini.
  const payment = usePaymentChoice(search.get("method"));
  const stripe = payment.status;

  const orderId = Number(params.orderId);

  const [order, setOrder] = useState<Order | null>(null);
  const [check, setCheck] = useState<PaymentCheck["state"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  // Cara bayar sudah dipilih di checkout: papar ringkas, pemilih penuh hanya bila tekan "Change".
  const chosenAtCheckout = search.has("method");
  const [changingMethod, setChangingMethod] = useState(false);
  // Bumped to check with Stripe again.
  const [tick, setTick] = useState(0);

  // Back from Stripe: paid (session_id), or the customer left the payment page.
  const returned = search.get("returned") === "1";
  const cancelled = search.get("cancelled") === "1";
  const sessionId = search.get("session_id");

  // Muat pesanan dan semak sama ada ia sudah dibayar.
  useEffect(() => {
    let stop = false;
    window.scrollTo({ top: 0, behavior: "instant" });

    const load = async () => {
      const token = localStorage.getItem("customerToken");
      if (!token || !Number.isSafeInteger(orderId) || orderId <= 0) {
        setError(token ? "Invalid order." : "Please log in to view this payment.");
        setLoading(false);
        return;
      }
      try {
        let current = (await getMyOrder(token, orderId)).data;
        // Unpaid: ask Stripe (the customer may have just paid).
        if (current.paymentStatus === "UNPAID") {
          try {
            const verification = await verifyStripePayment(token, orderId, sessionId);
            if (!stop) setCheck(verification.state);
            if (verification.paymentStatus === "PAID") current = (await getMyOrder(token, orderId)).data;
          } catch (verificationError) {
            console.warn("Payment check failed:", verificationError);
          }
        }
        if (stop) return;
        if (current.paymentStatus === "PAID") {
          if (returned) toast.add({ title: "Payment successful", description: `Order ${current.orderNumber} is paid. Thank you!`, type: "success" });
          router.replace(`/orders/${orderId}`);
          return;
        }
        setOrder(current);
      } catch (loadError) {
        if (!stop) setError(loadError instanceof Error ? loadError.message : "Failed to load order. Please try again.");
      } finally {
        if (!stop) setLoading(false);
      }
    };
    void load();
    return () => {
      stop = true;
    };
  }, [orderId, router, sessionId, returned, tick]);

  // A delayed method is still confirming: check again shortly.
  useEffect(() => {
    if (check !== "processing") return;
    const timer = window.setTimeout(() => setTick((value) => value + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [check, tick]);

  // Butang 'Pay now': minta URL Stripe dari backend dan pergi ke sana.
  /**
   * FUNGSI: handlePayment
   * APA: Minta server mencipta (atau guna semula) halaman Stripe untuk pesanan ini, kemudian bawa pelanggan ke sana
   *   (window.location.assign). Jika pesanan sudah dibayar, terus ke halaman pesanan.
   */
  async function handlePayment() {
    if (!order || paying) return;
    const token = localStorage.getItem("customerToken");
    if (!token) {
      router.push(`/login?redirect=/payment/${orderId}`);
      return;
    }
    setPaying(true);
    setError("");
    try {
      const latest = await getMyOrder(token, orderId);
      if (latest.data.paymentStatus === "PAID") {
        router.replace(`/orders/${orderId}`);
        return;
      }
      // Opens (or reuses) this order's Stripe payment page.
      window.location.assign(await startStripePayment(token, orderId, payment.method));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to start payment.";
      setError(message);
      toast.add({ title: "Payment failed", description: message, type: "error" });
      setPaying(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin" />
      </main>
    );
  }

  if (error && !order) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <p className="text-center text-destructive">{error}</p>
      </main>
    );
  }

  if (!order) return null;

  const isCancelled = order.status === "CANCELLED" || order.paymentStatus === "REFUNDED";

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-12">
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border bg-background shadow-sm">
        <div className="border-b p-6 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10">
            <CreditCard className="size-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">Lakoh Sport Payment</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pay securely with Stripe by card or by scanning a QR code.
            {stripe?.testMode && <span className="block">Test mode: no real money will be charged.</span>}
          </p>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Order Number</span>
            <span className="font-medium">{order.orderNumber}</span>
          </div>

          {/* Dari checkout: tunjuk pilihan sahaja (boleh tukar). Dari My Orders: pilih di sini. */}
          {chosenAtCheckout && !changingMethod ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Payment Method</span>
              <span className="flex items-center gap-3">
                <span className="font-medium">{payment.methods.find((item) => item.id === payment.method)?.label ?? payment.method}</span>
                <button
                  type="button"
                  onClick={() => setChangingMethod(true)}
                  className="text-sm font-medium text-brand-strong underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  Change
                </button>
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <span className="text-muted-foreground">Payment Method</span>
              <PaymentMethodPicker methods={payment.methods} value={payment.method} onChange={payment.setMethod} className="sm:grid-cols-1" />
            </div>
          )}

          <div className="rounded-xl bg-muted/50 p-5 text-center">
            <p className="text-sm text-muted-foreground">Total Amount</p>
            <p className="mt-2 text-3xl font-bold">RM {Number(order.total).toFixed(2)}</p>
            {Number(order.shippingFee ?? 0) > 0 && <p className="mt-1 text-xs text-muted-foreground">Includes delivery RM {Number(order.shippingFee).toFixed(2)}</p>}
            {Number(order.discount ?? 0) > 0 && (
              <p className="mt-1 text-xs font-medium text-brand-strong">
                Promo {order.promoCode} saved you RM {Number(order.discount).toFixed(2)}
              </p>
            )}
          </div>

          {check === "processing" ? (
            <p className="flex items-start gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
              Your payment is being confirmed by the payment provider. This page will update shortly.
            </p>
          ) : cancelled ? (
            <p className="text-sm text-muted-foreground" role="status">
              The payment wasn&apos;t completed. You can try again whenever you&apos;re ready.
            </p>
          ) : (
            returned && (
              <p className="text-sm text-muted-foreground" role="status">
                Payment has not been confirmed yet. Confirmation can take a moment. If your attempt was unsuccessful, you can try again.
              </p>
            )
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          {isCancelled ? (
            <p className="text-center text-sm text-destructive">Payment is unavailable for cancelled or refunded orders.</p>
          ) : (
            <Button className="w-full" size="lg" disabled={paying || check === "processing"} onClick={handlePayment}>
              {paying ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ShieldCheck className="mr-2 size-4" />}
              {paying ? "Opening secure payment..." : "Pay now"}
            </Button>
          )}

          <p className="text-center text-xs text-muted-foreground">
            You&apos;ll go to Stripe&apos;s secure payment page. Lakoh Sport never sees your card details.
          </p>
        </div>
      </div>
    </main>
  );
}
