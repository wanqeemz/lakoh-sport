"use client";
// OFFICE - BUTIRAN PESANAN: item, bayaran, langkah status, pengeluaran jersi,
// penghantaran dan invois.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  AlertCircle,
  FileText,
  Loader2,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { DeliveryDetails } from "@/components/orders/delivery-details";
import { ProductionCard } from "./production-card";
import { OrderProgressCard } from "./progress-card";
import { downloadInvoice } from "@/lib/api/invoice";
import { STEP_INFO, orderStep } from "@/lib/order-progress";

import {
  getAdminOrder,
  type AdminOrder,
} from "@/lib/api/admin-orders";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomJerseyDetails, isCustomDesignItem } from "@/components/orders/custom-jersey-details";
import { DesignFiles } from "@/components/orders/design-files";
import { TeamOrderDetails, isTeamOrderItem } from "@/components/orders/team-order-details";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";


// FUNGSI: formatCurrency dan formatDate - format RM dan tarikh waktu Malaysia untuk paparan Office.
function formatCurrency(amount: string | number) {
  return new Intl.NumberFormat("en-MY", {
    style: "currency",
    currency: "MYR",
  }).format(Number(amount));
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// KOMPONEN: StepBadge - lencana langkah semasa pesanan (Pending, Confirmed, Processing, Shipped ...).
function StepBadge({ order }: { order: AdminOrder }) {
  const step = orderStep(order);
  if (!step) return <Badge variant="destructive">CANCELLED</Badge>;
  return <Badge variant={step === "DELIVERED" ? "default" : step === "PENDING" ? "secondary" : "outline"}>{STEP_INFO[step].label.toUpperCase()}</Badge>;
}

// KOMPONEN: PaymentStatusBadge - lencana status bayaran (Unpaid, Paid, Failed, Refunded).
function PaymentStatusBadge({
  status,
}: {
  status: AdminOrder["paymentStatus"];
}) {
  const variants = {
    UNPAID: "secondary",
    PAID: "default",
    FAILED: "destructive",
    REFUNDED: "outline",
  } as const;

  return <Badge variant={variants[status]}>{status}</Badge>;
}

// Komponen utama halaman butiran pesanan.
/**
 * HALAMAN OFFICE /office/orders/:id
 * Memaparkan semua butiran satu pesanan untuk Admin:
 *   - ProgressCard: butang langkah seterusnya (Confirmed -> Processing -> Ready -> Shipped), dengan kurier dan tracking;
 *   - ProductionCard: kelulusan reka bentuk jersi custom dan peringkat pengeluaran, serta fail cetakan (ZIP);
 *   - barang, pemain, pelanggan, alamat penghantaran, bayaran dan invois.
 */
export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = Number(params.id);

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);


  // Muat pesanan dari backend.
  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");

    try {
      if (!Number.isInteger(orderId) || orderId <= 0) {
        throw new Error("Invalid order ID.");
      }

      const token = localStorage.getItem("adminToken");

      if (!token) {
        throw new Error("Admin token not found. Please sign in again.");
      }

      const result = await getAdminOrder(token, orderId);

      setOrder(result.data);

    } catch (err) {
      setOrder(null);
      setError(
        err instanceof Error ? err.message : "Unable to load order."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data from the API
    void loadOrder();
  }, [loadOrder, refreshKey]); // refreshKey berubah = muat semula

  // After a production stage change: reload quietly (no full-page spinner).
  // FUNGSI: handleProductionChanged - selepas peringkat pengeluaran ditukar, muat semula pesanan dan tunjuk mesej.
  async function handleProductionChanged(message: string) {
    try {
      const token = localStorage.getItem("adminToken");
      if (token) {
        const result = await getAdminOrder(token, orderId);
        setOrder(result.data);
      }
    } catch {
      // The change itself was saved; a manual refresh shows it.
    }
    setError("");
    setNotice(message);
  }

  // The process card saved a change: show the order it returned.
  // FUNGSI: handleProgressChanged - selepas langkah pesanan ditukar, kemas kini paparan dengan pesanan terbaru dari server.
  function handleProgressChanged(updated: AdminOrder, message: string) {
    setOrder((current) => (current ? { ...current, ...updated } : updated));
    setError("");
    setNotice(message);
  }

  // Muat turun invois PDF.
  // FUNGSI: handleInvoice - muat turun invois PDF pesanan ini.
  async function handleInvoice() {
    if (!order || downloading) return;
    setDownloading(true);
    setError("");
    try {
      const name = await downloadInvoice(order.id, "admin", order.invoice?.number ?? `invoice-${order.orderNumber}`);
      setNotice(`Invoice saved as ${name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to download the invoice.");
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        Loading order details...
      </div>
    );
  }


  if (!order) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" className="-ml-3 mb-3" nativeButton={false} render={<Link href="/office/orders" />}>
          <ArrowLeft className="mr-2 size-4" />
          Back to Orders
        </Button>

        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error || "Order not found."}
        </div>

        <Button
          variant="outline"
          onClick={() => setRefreshKey((value) => value + 1)}
        >
          <RefreshCw className="mr-2 size-4" />
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" className="-ml-3 mb-3">
          <Link href="/office/orders">
            <ArrowLeft className="mr-2 size-4" />
            Back to Orders
          </Link>
        </Button>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Order {order.orderNumber}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Placed on {formatDate(order.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StepBadge order={order} />
            <PaymentStatusBadge status={order.paymentStatus} />
            {(order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED") && (
              <Button variant="outline" size="sm" onClick={() => void handleInvoice()} disabled={downloading}>
                {downloading ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <FileText className="mr-1.5 size-4" />}
                {order.invoice ? `Invoice ${order.invoice.number}` : "Invoice"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-md border border-green-600/30 bg-green-600/5 p-3 text-sm">
          {notice}
        </div>
      )}

      <OrderProgressCard key={`${order.id}-${order.updatedAt}-${order.status}-${order.shippingStatus}`} order={order} onChanged={handleProgressChanged} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Custom (3D) jerseys and team orders are made to order: design review and production. */}
          {order.items.some((item) => isCustomDesignItem(item) || isTeamOrderItem(item)) && (
            <ProductionCard order={order} onChanged={handleProductionChanged} />
          )}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="size-5" />
                Order Items
              </CardTitle>
            </CardHeader>

            <CardContent>
              {order.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No items found for this order.
                </p>
              ) : (
                <div className="space-y-5">
                  
{order.items.map((item) => {
  const isCustomJersey = item.jerseyTemplateId != null;
  const isCustomDesign = isCustomDesignItem(item);

  const itemName =
    item.itemName ??
    item.product?.name ??
    item.jerseyTemplate?.name ??
    "Custom Jersey";

  return (
    <div
      key={item.id}
      className="flex flex-col gap-3 border-b pb-5 last:border-b-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="font-medium">{itemName}</p>

          {(isCustomJersey || isCustomDesign || isTeamOrderItem(item)) && (
            <Badge variant="secondary" className="mt-1">
              {isCustomDesign ? "Customer Design" : isTeamOrderItem(item) ? "Team Order" : "Custom Jersey"}
            </Badge>
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          {item.color && <>Color: <span className="font-medium text-foreground">{item.color}</span> · </>}Size: {item.size} · Quantity: {item.quantity}
        </p>

        {isCustomDesign && (
          <div className="rounded-lg border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Design & players</p>
              <a
                href={`/print/orders/${order.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <Printer className="h-3.5 w-3.5" /> Print job sheet
              </a>
            </div>
            <CustomJerseyDetails item={item} showFiles />
            <div className="mt-4 border-t pt-4">
              <DesignFiles item={item} orderNumber={order.orderNumber} production />
            </div>
          </div>
        )}

        {isTeamOrderItem(item) && (
          <div className="space-y-2">
            <a
              href={`/print/orders/${order.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              <Printer className="h-3.5 w-3.5" /> Print job sheet
            </a>
            <TeamOrderDetails item={item} showFiles />
          </div>
        )}

        {isCustomJersey && (
          <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
            <p className="font-medium">
              Jersey Customization
            </p>

            <p>
              Color:{" "}
              {item.jerseyColor === "default"
                ? "Original Design"
                : item.jerseyColor ?? "Not specified"}
            </p>

            <p>
              Player Name: {item.playerName || "None"}
            </p>

            <p>
              Player Number: {item.playerNumber || "None"}
            </p>

            <p>
              Template ID: {item.jerseyTemplateId}
            </p>
          </div>
        )}

        {!isCustomJersey && item.playerName && (
          <p className="text-sm text-muted-foreground">
            Player name: {item.playerName}
          </p>
        )}

        {!isCustomJersey && item.playerNumber && (
          <p className="text-sm text-muted-foreground">
            Player number: {item.playerNumber}
          </p>
        )}

        <p className="text-sm text-muted-foreground">
          Unit price: {formatCurrency(item.price)}
        </p>
      </div>

      <p className="shrink-0 font-semibold">
        {formatCurrency(
          Number(item.price) * item.quantity
        )}
      </p>
    </div>
  );
})}

  
                </div>
              )}

              <div className="mt-6 space-y-1.5 border-t pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Items</span>
                  <span>{formatCurrency(String(Number(order.total) - Number(order.shippingFee ?? 0) + Number(order.discount ?? 0)))}</span>
                </div>
                {Number(order.discount ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Promo code{order.promoCode ? ` · ${order.promoCode}` : ""}</span>
                    <span className="font-medium text-brand-strong">− {formatCurrency(String(order.discount))}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Delivery
                    {order.shippingZone ? ` · ${order.shippingZone === "EAST" ? "Sabah/Sarawak/Labuan" : "Peninsular"}` : ""}
                    {order.shippingWeight ? ` · ${(order.shippingWeight / 1000).toFixed(1)} kg` : ""}
                  </span>
                  <span>{Number(order.shippingFee ?? 0) > 0 ? formatCurrency(String(order.shippingFee)) : "Free"}</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t pt-4">
                <span className="font-semibold">Order Total</span>
                <span className="text-xl font-bold">
                  {formatCurrency(order.total)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Order Information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Order ID</p>
                <p className="font-medium">{order.id}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Order Number</p>
                <p className="font-medium">{order.orderNumber}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Created</p>
                <p className="font-medium">{formatDate(order.createdAt)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Last Updated</p>
                <p className="font-medium">{formatDate(order.updatedAt)}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-brand-strong/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="size-5" />
                Deliver to
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DeliveryDetails order={order} fallback={{ name: order.customer.name, phone: order.customer.phone }} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="size-5" />
                Customer
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-muted-foreground">Name</p>
                <p className="font-medium">{order.customer.name}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Email</p>
                <p className="break-all font-medium">{order.customer.email}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Phone</p>
                <p className="font-medium">
                  {order.customer.phone || "Not provided"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Customer ID</p>
                <p className="font-medium">{order.customer.id}</p>
              </div>
            </CardContent>
          </Card>


        </div>
      </div>
    </div>
  );
}