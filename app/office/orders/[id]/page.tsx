"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  AlertCircle,
  Loader2,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  Save,
  UserRound,
} from "lucide-react";
import { DeliveryDetails } from "@/components/orders/delivery-details";
import { ProductionCard } from "./production-card";

import {
  getAdminOrder,
  updateOrderStatus,
  updateOrderShipping,
  type AdminOrder,
  type OrderStatus,
  type ShippingStatus,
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

const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "COMPLETED",
  "CANCELLED",
];

const SHIPPING_STATUSES: ShippingStatus[] = [
  "NOT_SHIPPED",
  "READY_TO_SHIP",
  "SHIPPED",
  "DELIVERED",
];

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

function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const variants: Record<
    OrderStatus,
    "default" | "secondary" | "destructive" | "outline"
  > = {
    PENDING: "secondary",
    CONFIRMED: "default",
    PROCESSING: "outline",
    COMPLETED: "default",
    CANCELLED: "destructive",
  };

  return <Badge variant={variants[status]}>{status}</Badge>;
}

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

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = Number(params.id);

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [selectedStatus, setSelectedStatus] =
    useState<OrderStatus>("PENDING");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedShippingStatus, setSelectedShippingStatus] =
  useState<ShippingStatus>("NOT_SHIPPED");
    const [courierName, setCourierName] = useState("");
    const [trackingNumber, setTrackingNumber] = useState("");
    const [savingShipping, setSavingShipping] = useState(false);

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
      setSelectedStatus(result.data.status);
      setSelectedShippingStatus(result.data.shippingStatus);
      setCourierName(result.data.courierName ?? "");
      setTrackingNumber(result.data.trackingNumber ?? "");
      setSelectedStatus(result.data.status);

    } catch (err) {
      setOrder(null);
      setError(
        err instanceof Error ? err.message : "Unable to load order."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId, refreshKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data from the API
    void loadOrder();
  }, [loadOrder]);

  // After a production stage change: reload quietly (no full-page spinner).
  async function handleProductionChanged(message: string) {
    try {
      const token = localStorage.getItem("adminToken");
      if (token) {
        const result = await getAdminOrder(token, orderId);
        setOrder(result.data);
        setSelectedStatus(result.data.status);
        setSelectedShippingStatus(result.data.shippingStatus);
      }
    } catch {
      // The change itself was saved; a manual refresh shows it.
    }
    setError("");
    setNotice(message);
  }

  async function handleSaveStatus() {
    if (!order || selectedStatus === order.status) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const token = localStorage.getItem("adminToken");

      if (!token) {
        throw new Error("Admin token not found. Please sign in again.");
      }

      const result = await updateOrderStatus(
        token,
        order.id,
        selectedStatus
      );

      setOrder((current) =>
        current
          ? { ...current, status: result.data.status }
          : result.data
      );
      setSelectedStatus(result.data.status);
      setNotice("Order status updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update order status."
      );
    } finally {
      setSaving(false);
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

  async function handleSaveShipping() {
        if (!order) return;

        setSavingShipping(true);
        setError("");
        setNotice("");

        try {
            const token = localStorage.getItem("adminToken");

            if (!token) {
            throw new Error("Admin token not found. Please sign in again.");
            }

            const result = await updateOrderShipping(token, order.id, {
            shippingStatus: selectedShippingStatus,
            courierName: courierName.trim(),
            trackingNumber: trackingNumber.trim(),
            });

            setOrder((current) =>
            current
                ? {
                    ...current,
                    ...result.data,
                }
                : result.data
            );

            setSelectedShippingStatus(result.data.shippingStatus);
            setSelectedStatus(result.data.status);
            setCourierName(result.data.courierName ?? "");
            setTrackingNumber(result.data.trackingNumber ?? "");
            // Marking an order delivered also completes it (done by the server).
            setNotice(
              result.data.status === "COMPLETED" && order.status !== "COMPLETED"
                ? "Marked as delivered. The order is now Completed."
                : "Shipping information updated successfully."
            );
        } catch (err) {
            setError(
            err instanceof Error
                ? err.message
                : "Unable to update shipping information."
            );
        } finally {
            setSavingShipping(false);
        }
    }

  if (!order) {
    return (
      <div className="space-y-4">
        
        <Button
        variant="ghost"
        className="-ml-3 mb-3"
        render={<Link href="/office/orders" />}
        >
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
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {order.items.some((item) => isCustomDesignItem(item)) && (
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
          Size: {item.size} · Quantity: {item.quantity}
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

        {isTeamOrderItem(item) && <TeamOrderDetails item={item} showFiles />}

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


            <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                <Package className="size-5" />
                Shipping & Tracking
                </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
                <div className="space-y-2">
                <label
                    htmlFor="shipping-status"
                    className="text-sm font-medium"
                >
                    Shipping status
                </label>

                <select
                    id="shipping-status"
                    value={selectedShippingStatus}
                    onChange={(event) =>
                    setSelectedShippingStatus(
                        event.target.value as ShippingStatus
                    )
                    }
                    disabled={savingShipping}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                    {SHIPPING_STATUSES.map((status) => (
                    <option key={status} value={status}>
                        {status.replaceAll("_", " ")}
                    </option>
                    ))}
                </select>
                </div>

                <div className="space-y-2">
                <label
                    htmlFor="courier-name"
                    className="text-sm font-medium"
                >
                    Courier name
                </label>

                <input
                    id="courier-name"
                    value={courierName}
                    onChange={(event) => setCourierName(event.target.value)}
                    placeholder="e.g. J&T Express"
                    maxLength={100}
                    disabled={savingShipping}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                />
                </div>

                <div className="space-y-2">
                <label
                    htmlFor="tracking-number"
                    className="text-sm font-medium"
                >
                    Tracking number
                </label>

                <input
                    id="tracking-number"
                    value={trackingNumber}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                    placeholder="Enter tracking number"
                    maxLength={100}
                    disabled={savingShipping}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                />
                </div>

                {selectedShippingStatus === "SHIPPED" &&
                (!courierName.trim() || !trackingNumber.trim()) && (
                    <p className="text-xs text-destructive">
                    Courier name and tracking number are required when shipping.
                    </p>
                )}

                <Button
                className="w-full"
                onClick={handleSaveShipping}
                disabled={
                    savingShipping ||
                    (selectedShippingStatus === "SHIPPED" &&
                    (!courierName.trim() || !trackingNumber.trim()))
                }
                >
                {savingShipping ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                    <Save className="mr-2 size-4" />
                )}
                {savingShipping ? "Saving..." : "Save Shipping"}
                </Button>

                {order.shippedAt && (
                <div className="text-sm">
                    <p className="text-muted-foreground">Shipped at</p>
                    <p className="font-medium">{formatDate(order.shippedAt)}</p>
                </div>
                )}

                {order.deliveredAt && (
                <div className="text-sm">
                    <p className="text-muted-foreground">Delivered at</p>
                    <p className="font-medium">{formatDate(order.deliveredAt)}</p>
                </div>
                )}

                <p className="text-xs text-muted-foreground">
                Shipping status is managed separately from order and payment status.
                </p>
            </CardContent>
            </Card>

          <Card>
            <CardHeader>
              <CardTitle>Update Order Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="order-status"
                  className="text-sm font-medium"
                >
                  Fulfilment status
                </label>
                <select
                  id="order-status"
                  value={selectedStatus}
                  onChange={(event) =>
                    setSelectedStatus(event.target.value as OrderStatus)
                  }
                  disabled={saving}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                className="w-full"
                onClick={handleSaveStatus}
                disabled={saving || selectedStatus === order.status}
              >
                {saving ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Save className="mr-2 size-4" />
                )}
                {saving ? "Saving..." : "Save Status"}
              </Button>

              <p className="text-xs text-muted-foreground">
                This updates the order fulfilment status only. Payment status
                remains unchanged.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}