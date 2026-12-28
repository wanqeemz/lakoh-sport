"use client";
// HALAMAN BUTIRAN PESANAN (pelanggan): status, item, bayaran, penghantaran,
// invois, batal pesanan dan ulasan.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { getMyOrder } from "@/lib/api/orders";
import type { Order } from "@/lib/types/order";
import Link from "next/link";
import { ArrowLeft, FileText, Loader2, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";

import { OrderCancelDialog } from "@/components/orders/order-cancel-dialog";
import { OrderStepper, StepSummary, TrackingPanel } from "@/components/orders/order-progress";
import { downloadInvoice } from "@/lib/api/invoice";
import { STEP_INFO, orderStep } from "@/lib/order-progress";
import { orderItemImage } from "@/lib/order-item-image";
import { toast } from "@/components/ui/toast";
import { CustomJerseyProgress } from "@/components/orders/custom-jersey-progress";
import { PRODUCTION_LOCKED } from "@/lib/production";
import { DeliveryDetails } from "@/components/orders/delivery-details";
import { CustomJerseyDetails, isCustomDesignItem } from "@/components/orders/custom-jersey-details";
import { DesignFiles } from "@/components/orders/design-files";
import { TeamOrderDetails, isTeamOrderItem } from "@/components/orders/team-order-details";
import { OrderReceivedCard } from "@/components/orders/order-received";
import { OrderReviews } from "@/components/orders/order-reviews";
import { BlurImage } from "@/components/products/blur-image";

const STEP_CLASS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  CONFIRMED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  PROCESSING: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  READY_TO_SHIP: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300",
  SHIPPED: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300",
  DELIVERED: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  CANCELLED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};



// Komponen utama halaman butiran pesanan.
/**
 * HALAMAN /orders/:id (BUTIRAN PESANAN PELANGGAN)
 * Memaparkan: garis masa status (OrderStepper), kurier dan tracking, peringkat pengeluaran jersi custom,
 *   barang (dengan gambar warna yang dibeli), butiran penghantaran, ringkasan bayaran (diskaun, penghantaran),
 *   butang "Order received", ulasan, invois, dan pautan untuk mengubah reka bentuk jersi jika masih dibenarkan.
 */
export default function OrderDetailsPage() {
  const params = useParams();

  const orderId = Number(params.id);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  /** Load the order again (after "Order received"). */
  // Muat semula pesanan selepas ada perubahan.
  // FUNGSI: reloadOrder - muat semula pesanan dari server (contoh selepas membatalkan atau mengesahkan penerimaan).
  async function reloadOrder() {
    const token = localStorage.getItem("customerToken");
    if (!token || !orderId) return;
    try {
      setOrder((await getMyOrder(token, orderId)).data);
    } catch {
      // The page keeps what it has; a refresh shows the change.
    }
  }

  // Muat turun invois PDF.
  // FUNGSI: saveInvoice - muat turun invois PDF (hanya untuk pesanan yang dibayar).
  async function saveInvoice() {
    if (!order || downloading) return;
    setDownloading(true);
    try {
      await downloadInvoice(order.id, "customer", order.invoice?.number ?? `invoice-${order.orderNumber}`);
    } catch (err) {
      toast.add({ title: "Invoice", description: err instanceof Error ? err.message : "Unable to download the invoice.", type: "error" });
    } finally {
      setDownloading(false);
    }
  }

  // Muat pesanan dari backend semasa halaman dibuka.
  useEffect(() => {

    window.scrollTo({
        top: 0,
        behavior: "instant",
    });

    const fetchOrder = async () => {
      const token = localStorage.getItem("customerToken");

      if (!token || !orderId) {
        setLoading(false);
        return;
      }

      try {
        const result = await getMyOrder(
          token,
          orderId
        );

        setOrder(result.data);
      } catch (error) {
        console.error("Failed to fetch order:", error);

        setError(
            error instanceof Error
            ? error.message
            : "Failed to load order. Please try again."
        );
        } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [orderId]);


  if (loading) {
    return (
      <main className="min-h-screen bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
          <div className="h-8 w-48 animate-pulse rounded-md bg-muted" />
        </div>
      </main>
    );
  }

  if (!order) {
    return (
        <main className="min-h-screen bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
            <Button
            variant="ghost"
            className="mb-6 -ml-3"
            >
            <Link href="/profile/orders">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Orders
            </Link>
            </Button>

            <div className="rounded-2xl border bg-background px-6 py-16 text-center shadow-sm">
            <h1 className="text-2xl font-bold">
                {error ? "Unable to Load Order" : "Order Not Found"}
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
                {error ||
                "This order could not be found or is no longer available."}
            </p>

            <Button className="mt-6">
                <Link href="/profile/orders">
                Return to My Orders
                </Link>
            </Button>
            </div>
        </div>
        </main>
    );
    }

    

  const customItem = order.items.find((item) => isCustomDesignItem(item));
  // Team orders go through design review and production too.
  const madeToOrder = Boolean(customItem || order.items.some((item) => isTeamOrderItem(item)));
  const step = orderStep(order);
  const invoiceReady = order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED";
  const invoiceButton = invoiceReady && (
    <Button variant="outline" size="sm" onClick={() => void saveInvoice()} disabled={downloading}>
      {downloading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileText className="mr-1.5 h-4 w-4" />}
      Download invoice
    </Button>
  );
  const designEditable =
    (order.status === "PENDING" || order.status === "CONFIRMED") &&
    order.paymentStatus !== "REFUNDED" &&
    !(order.productionStage && PRODUCTION_LOCKED.includes(order.productionStage));

  return (
    <main className="min-h-screen bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
        {/* Back */}
        <Button
        variant="ghost"
        className="mb-6 -ml-3"
        >
        <Link
            href="/profile/orders"
            className="flex items-center"
        >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Orders
        </Link>
        </Button>


        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
            <p className="text-sm text-muted-foreground">
                Order Details
            </p>

            <h1 className="mt-1 text-3xl font-bold tracking-tight">
                {order.orderNumber}
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
                Placed on{" "}
                {new Date(order.createdAt).toLocaleDateString(
                "en-MY",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                }
                )}
            </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge className={STEP_CLASS[step ?? "CANCELLED"]}>{step ? STEP_INFO[step].label.toUpperCase() : "CANCELLED"}</Badge>
              {invoiceButton}
            </div>
        </div>

        <section aria-labelledby="order-process" className="rounded-2xl border bg-background p-6 shadow-sm">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="order-process" className="flex items-center gap-2 text-lg font-semibold">
                <Truck className="h-5 w-5" /> Order Process &amp; Tracking
              </h2>
              <div className="mt-1">
                <StepSummary order={order} />
              </div>
            </div>
          </div>
          <OrderStepper order={order} />
          {step && (
            <div className="mt-6 border-t pt-5">
              <p className="mb-3 text-sm font-semibold">Shipping &amp; tracking</p>
              <TrackingPanel order={order} />
            </div>
          )}
        </section>

        {/* The customer confirms delivery (not the office), then rates the items. */}
        {step === "SHIPPED" && <OrderReceivedCard orderId={order.id} orderNumber={order.orderNumber} onReceived={() => void reloadOrder()} />}
        {step === "DELIVERED" && <OrderReviews orderId={order.id} />}

        {madeToOrder && order.status !== "CANCELLED" && (
          <div className="mt-6 rounded-2xl border bg-background p-6 shadow-sm">
            <h2 className="mb-6 text-lg font-semibold">Design &amp; Production</h2>
            <CustomJerseyProgress order={order} editHref={designEditable && customItem ? `/jersey-designer?order=${order.id}&item=${customItem.id}` : null} />
          </div>
        )}

        {/* Delivery address */}
        <div className="mt-6 rounded-2xl border bg-background p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">Delivery details</h2>
          <DeliveryDetails order={order} />
        </div>

        <Separator className="my-8" />

        {/* Order Summary */}

<div className="rounded-2xl border bg-background p-6 shadow-sm">
  <h2 className="text-lg font-semibold">
    Order Items
  </h2>

  <div className="mt-6 space-y-6">
    {order.items.map((item, index) => (
      <div key={item.id}>
        <div className="flex gap-4">
          {/* Product Image */}
          {orderItemImage(item) ? (
            <BlurImage
              src={`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"}${orderItemImage(item)}`}
              alt={item.product?.name ?? item.itemName ?? item.jerseyTemplate?.name ?? "Custom Jersey"}
              className="h-20 w-20 rounded-lg bg-muted"
             
            />
          ) : (
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Package className="h-8 w-8 text-muted-foreground" />
            </div>
          )}

          {/* Product Information */}
          <div className="min-w-0 flex-1">
                <h3 className="font-semibold">
                {item.product?.name ??
  item.itemName ??
  item.jerseyTemplate?.name ??
  "Custom Jersey"}
                </h3>

                {isCustomDesignItem(item) && <CustomJerseyDetails item={item} />}
                {isTeamOrderItem(item) && <TeamOrderDetails item={item} />}
                {isCustomDesignItem(item) && (
                  <div className="mt-3">
                    <DesignFiles item={item} orderNumber={order.orderNumber} />
                  </div>
                )}

                {isCustomDesignItem(item) && designEditable && (
                    <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-sm">
                      <Link
                        href={`/jersey-designer?order=${order.id}&item=${item.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        Edit design
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {order.paymentStatus === "PAID"
                          ? "You can change the design, names, numbers and sizes until production starts. The number of jerseys stays the same."
                          : "You can change anything until production starts. Adding or removing players updates the total."}
                      </p>
                    </div>
                  )}

                {item.jerseyTemplateId != null && (
  <div className="mt-2 space-y-1 text-sm text-muted-foreground">
    <p className="font-medium">Custom Jersey</p>

    <p>
      Color:{" "}
      {item.jerseyColor === "default"
        ? "Original Design"
        : item.jerseyColor ?? "Not specified"}
    </p>

    <p>Player Name: {item.playerName || "None"}</p>
    <p>Player Number: {item.playerNumber || "None"}</p>
  </div>
)}

                <p className="mt-1 text-sm text-muted-foreground">
                {item.color && <>Color: {item.color} · </>}Size: {item.size}
                </p>

                <p className="text-sm text-muted-foreground">
                Quantity: {item.quantity}
                </p>

                <p className="mt-2 text-sm">
                RM {Number(item.price).toFixed(2)} per item
                </p>
            </div>

                {/* Line Total */}
                <div className="text-right">
                    <p className="font-semibold">
                    RM{" "}
                    {(
                        Number(item.price) * item.quantity
                    ).toFixed(2)}
                    </p>
                </div>
            </div>

            {index < order.items.length - 1 && (
            <Separator className="mt-6" />
            )}
        </div>
        ))}
        </div>
        </div>
        
        {/* Order Total */}
<div className="mt-6 rounded-2xl border bg-background p-6 shadow-sm">
  <h2 className="text-lg font-semibold">
    Payment Summary
  </h2>

  <div className="mt-4 flex items-center justify-between">
  <span className="text-sm text-muted-foreground">
    Payment Status
  </span>

  <Badge
    className={
      order.paymentStatus === "PAID"
        ? "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300"
        : "bg-yellow-100 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-300"
    }
  >
    {order.paymentStatus}
  </Badge>
</div>

  <Separator className="my-4" />

  <div className="flex items-center justify-between">
    <span className="text-sm text-muted-foreground">
      Subtotal
    </span>

    <span className="font-medium">
      RM{" "}
      {order.items
        .reduce(
          (total, item) =>
            total + Number(item.price) * item.quantity,
          0
        )
        .toFixed(2)}
    </span>
  </div>

  {Number(order.discount ?? 0) > 0 && (
    <div className="mt-3 flex items-center justify-between">
      <span className="text-sm text-muted-foreground">Discount{order.promoCode ? ` (${order.promoCode})` : ""}</span>
      <span className="font-medium text-brand-strong">− RM {Number(order.discount).toFixed(2)}</span>
    </div>
  )}

  <div className="mt-3 flex items-center justify-between">
    <span className="text-sm text-muted-foreground">
      Delivery
      {order.shippingWeight ? ` · ${(order.shippingWeight / 1000).toFixed(1)} kg` : ""}
    </span>

    <span className="font-medium">
      {Number(order.shippingFee ?? 0) > 0 ? `RM ${Number(order.shippingFee).toFixed(2)}` : "Free"}
    </span>
  </div>

  <Separator className="my-4" />

  <div className="flex items-center justify-between">
    <span className="text-base font-semibold">
      Total
    </span>

    <span className="text-xl font-bold">
      RM {Number(order.total).toFixed(2)}
    </span>
  </div>
  {invoiceReady && (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3 text-sm">
      <span className="text-muted-foreground">{order.invoice ? `Invoice ${order.invoice.number}` : "Your invoice is ready."}</span>
      {invoiceButton}
    </div>
  )}
  
</div>

    <div className="mt-6 flex justify-end">
        <OrderCancelDialog
            order={order}
            onCancelled={setOrder}
        />
    </div>

</div>
        
    </main>
    );
}