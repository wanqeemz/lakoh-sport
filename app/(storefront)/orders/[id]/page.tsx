"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { getMyOrder } from "@/lib/api/orders";
import type { Order } from "@/lib/types/order";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Package } from "lucide-react";
import type { OrderStatus } from "@/lib/types/order";
import { Badge } from "@/components/ui/badge";

import { OrderCancelDialog } from "@/components/orders/order-cancel-dialog";
import { OrderStatusTimeline } from "@/components/orders/order-status-timeline";
import { CustomJerseyProgress } from "@/components/orders/custom-jersey-progress";
import { PRODUCTION_LOCKED } from "@/lib/production";
import { DeliveryDetails } from "@/components/orders/delivery-details";
import { CustomJerseyDetails, isCustomDesignItem } from "@/components/orders/custom-jersey-details";
import { DesignFiles } from "@/components/orders/design-files";
import { TeamOrderDetails, isTeamOrderItem } from "@/components/orders/team-order-details";

function getStatusClass(status: OrderStatus) {
  switch (status) {
    case "PENDING":
      return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400";
    case "CONFIRMED":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400";
    case "PROCESSING":
      return "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400";
    case "COMPLETED":
      return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
    case "CANCELLED":
      return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}


function getTrackingUrl(
  courierName: string,
  trackingNumber: string
): string | null {
  const courier = courierName.toLowerCase();

  if (courier.includes("j&t") || courier.includes("jnt")) {
    return `https://www.jtexpress.my/trajectoryQuery?bills=${encodeURIComponent(trackingNumber)}`;
  }

  if (courier.includes("pos malaysia") || courier.includes("poslaju")) {
    return `https://tracking.pos.com.my/tracking/${encodeURIComponent(trackingNumber)}`;
  }

  if (courier.includes("ninja van") || courier.includes("ninjavan")) {
    return `https://www.ninjavan.co/en-my/tracking?id=${encodeURIComponent(trackingNumber)}`;
  }

  if (courier.includes("dhl")) {
    return `https://www.dhl.com/my-en/home/tracking.html?tracking-id=${encodeURIComponent(trackingNumber)}`;
  }

  return null;
}


export default function OrderDetailsPage() {
  const params = useParams();

  const orderId = Number(params.id);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

            <Badge
            className={getStatusClass(order.status)}
            >
            {order.status}
            </Badge>
        </div>

        <div className="rounded-2xl border bg-background p-6 shadow-sm">
  <h2 className="mb-6 text-lg font-semibold">
    {customItem && order.status !== "CANCELLED" ? "Custom Jersey Progress" : "Order Progress"}
  </h2>

  {customItem && order.status !== "CANCELLED" ? (
    <CustomJerseyProgress order={order} editHref={designEditable ? `/jersey-designer?order=${order.id}&item=${customItem.id}` : null} />
  ) : (
    <OrderStatusTimeline
      status={order.status}
      statusHistory={order.statusHistory ?? []}
    />
  )}
</div>  

{/* Delivery address */}
<div className="mt-6 rounded-2xl border bg-background p-6 shadow-sm">
  <h2 className="mb-4 text-lg font-semibold">Delivery details</h2>
  <DeliveryDetails order={order} />
</div>

{/* Shipping & Tracking */}
<div className="mt-6 rounded-2xl border bg-background p-6 shadow-sm">
  <div className="flex items-center gap-2">
    <Package className="h-5 w-5" />
    <h2 className="text-lg font-semibold">
      Shipping & Tracking
    </h2>
  </div>

  <div className="mt-5 space-y-4">
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm text-muted-foreground">
        Shipping status
      </span>

      <Badge>
        {order.shippingStatus.replaceAll("_", " ")}
      </Badge>
    </div>

    {order.courierName && (
      <div>
        <p className="text-sm text-muted-foreground">Courier</p>
        <p className="font-medium">{order.courierName}</p>
      </div>
    )}

    {order.trackingNumber && (
      <div>
        <p className="text-sm text-muted-foreground">
          Tracking number
        </p>

        <div className="mt-1 flex flex-wrap items-center gap-2">
          <code className="rounded bg-muted px-2 py-1 text-sm">
            {order.trackingNumber}
          </code>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(
                order.trackingNumber!
              );
              // toast.success("Tracking number copied.");
            }}
          >
            Copy
          </Button>
        </div>
      </div>
    )}

    {order.shippedAt && (
      <div>
        <p className="text-sm text-muted-foreground">Shipped at</p>
        <p className="font-medium">
          {new Date(order.shippedAt).toLocaleString("en-MY")}
        </p>
      </div>
    )}

    {order.deliveredAt && (
      <div>
        <p className="text-sm text-muted-foreground">Delivered at</p>
        <p className="font-medium">
          {new Date(order.deliveredAt).toLocaleString("en-MY")}
        </p>
      </div>
    )}

    {order.courierName && order.trackingNumber &&
      getTrackingUrl(order.courierName, order.trackingNumber) && (
        <Button
          type="button"
          className="w-full"
          onClick={() => {
            window.open(
              getTrackingUrl(
                order.courierName!,
                order.trackingNumber!
              )!,
              "_blank",
              "noopener,noreferrer"
            );
          }}
        >
          Track Shipment
        </Button>
      )}

    {order.shippingStatus === "NOT_SHIPPED" && (
      <p className="text-sm text-muted-foreground">
        Your order has not been shipped yet. Tracking details will
        appear here once your order is dispatched.
      </p>
    )}

    {order.shippingStatus === "READY_TO_SHIP" && (
      <p className="text-sm text-muted-foreground">
        Your order is being prepared for shipment.
      </p>
    )}
  </div>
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
          {(item.product?.image ?? item.previewImageUrl ?? item.jerseyTemplate?.thumbnail) ? (
            <img
  src={`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"}${
    item.product?.image ?? item.previewImageUrl ?? item.jerseyTemplate?.thumbnail
  }`}
  alt={
    item.product?.name ??
    item.itemName ??
    item.jerseyTemplate?.name ??
    "Custom Jersey"
  }
  className="h-20 w-20 rounded-lg bg-muted object-contain"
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
                Size: {item.size}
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