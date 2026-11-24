
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";

import { verifyBillplzPayment } from "@/lib/api/billplz-payment";
import { getMyOrder } from "@/lib/api/orders";
import { startBillplzPayment } from "@/lib/api/billplz-payment";
import type { Order } from "@/lib/types/order";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export default function PaymentPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();

  const orderId = Number(params.orderId);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  // Back from the Billplz page (the payment may still be confirming).
  const returned = useSearchParams().get("returned") === "1";

  
useEffect(() => {
  let cancelled = false;

  window.scrollTo({
    top: 0,
    behavior: "instant",
  });

  const fetchOrder = async () => {
    const token = localStorage.getItem("customerToken");

    if (!token || !Number.isSafeInteger(orderId) || orderId <= 0) {
      if (!cancelled) {
        setError(token ? "Invalid order." : "Please log in to view this payment.");
        setLoading(false);
      }
      return;
    }

    if (!cancelled) {
      setLoading(true);
      setError("");
    }

    try {
      // 1. Fetch current order
      const result = await getMyOrder(token, orderId);
      let currentOrder = result.data;

      // 2. Reconcile unpaid orders with Billplz
      if (currentOrder.paymentStatus === "UNPAID") {
        try {
          const verification = await verifyBillplzPayment(
            token,
            orderId
          );

          // 3. Fetch the latest order after successful verification
          if (verification.paymentStatus === "PAID") {
            const updated = await getMyOrder(token, orderId);
            currentOrder = updated.data;
          }
        } catch (verificationError) {
          // Keep showing the order even if verification fails
          console.warn(
            "Billplz verification failed:",
            verificationError
          );
        }
      }

      if (!cancelled) {
        // Already paid: nothing to pay here, show the order instead.
        if (currentOrder.paymentStatus === "PAID") {
          router.replace(`/orders/${orderId}`);
          return;
        }

        setOrder(currentOrder);
      }
    } catch (error) {
      if (!cancelled) {
        console.error("Failed to fetch order:", error);
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load order. Please try again."
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  };

  void fetchOrder();

  return () => {
    cancelled = true;
  };
}, [orderId, router]);


  
async function handlePayment() {
  if (!order || paying) return;

  const token = localStorage.getItem("customerToken");

  if (!token) {
    router.push("/login");
    return;
  }

  setPaying(true);
  setError("");

  try {
    // Check current payment status before creating a bill
    const result = await getMyOrder(token, orderId);

    if (result.data.paymentStatus === "PAID") {
      router.replace(`/orders/${orderId}`);
      return;
    }

    // Create or reuse Billplz bill
    const paymentUrl = await startBillplzPayment(
      token,
      orderId
    );

    // Redirect customer to Billplz Sandbox
    window.location.assign(paymentUrl);

  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Unable to start payment.";

    setError(message);

    toast.add({
      title: "Payment failed",
      description: message,
      type: "error",
    });
  } finally {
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

  const isPaid = order.paymentStatus === "PAID";
  const isCancelled = order.status === "CANCELLED" || order.paymentStatus === "REFUNDED";

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-12">
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border bg-background shadow-sm">
        <div className="border-b p-6 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10">
            <CreditCard className="size-7 text-primary" />
          </div>

          <h1 className="text-2xl font-bold">
            Lakoh Sport Payment
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Pay through Billplz Sandbox. No real money will be charged.
          </p>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Order Number
            </span>
            <span className="font-medium">
              {order.orderNumber}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Payment Method
            </span>
            <span className="font-medium">
              Billplz Sandbox (FPX)
            </span>
          </div>

          <div className="rounded-xl bg-muted/50 p-5 text-center">
            <p className="text-sm text-muted-foreground">
              Total Amount
            </p>

            <p className="mt-2 text-3xl font-bold">
              RM {Number(order.total).toFixed(2)}
            </p>
            {Number(order.shippingFee ?? 0) > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Includes delivery RM {Number(order.shippingFee).toFixed(2)}
              </p>
            )}
            {Number(order.discount ?? 0) > 0 && (
              <p className="mt-1 text-xs font-medium text-brand-strong">
                Promo {order.promoCode} saved you RM {Number(order.discount).toFixed(2)}
              </p>
            )}
          </div>

          {returned && !isPaid && (
            <p className="text-sm text-muted-foreground" role="status">
              Payment has not been confirmed yet. Confirmation can take a moment.
              If your attempt was unsuccessful, you can try again. Refresh this page or check your order history for an update.
            </p>
          )}

          {error && (
            <p className="text-sm text-destructive">
              {error}
            </p>
          )}

          {isPaid ? (
  <div className="space-y-3 text-center">
    <ShieldCheck className="mx-auto h-10 w-10 text-green-600 dark:text-green-400" />

    <p className="font-semibold text-green-600 dark:text-green-400">
      Payment Successful!
    </p>

    {/* <p className="text-sm text-muted-foreground">
      Redirecting to your order details...
    </p> */}

    <Button
      className="w-full"
      onClick={() => router.replace(`/orders/${order.id}`)}
    >
      View Order
    </Button>
  </div>
          ) : isCancelled ? (
            <p className="text-center text-sm text-destructive">
              Payment is unavailable for cancelled or refunded orders.
            </p>
          ) : (
            <Button
              className="w-full"
              size="lg"
              disabled={paying}
              onClick={handlePayment}
            >
              {paying ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <ShieldCheck className="mr-2 size-4" />
              )}

              {paying ? "Opening Billplz..." : "Pay with Billplz Sandbox"}
            </Button>
          )}

          <p className="text-center text-xs text-muted-foreground">
            You’ll be redirected to Billplz Sandbox to complete your test payment.
          </p>
        </div>
      </div>
    </main>
  );
}
