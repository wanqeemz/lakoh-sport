"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";

import { getMyOrders, OrderApiError } from "@/lib/api/orders";
import type { Order, OrderStatus } from "@/lib/types/order";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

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

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    const fetchOrders = async () => {
      const token = localStorage.getItem("customerToken");

      if (!token) {
        setError("Please sign in to view your orders.");
        setNeedsLogin(true);
        setLoading(false);
        return;
      }

      try {
        const result = await getMyOrders(token);

        setOrders(result.data ?? []);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Unable to load orders. Please try again.");
        if (error instanceof OrderApiError && error.status === 401) {
          localStorage.removeItem("customerToken");
          setNeedsLogin(true);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
          <div className="space-y-3">
            <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-64 animate-pulse rounded-md bg-muted" />
          </div>

          <div className="mt-8 space-y-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-48 animate-pulse rounded-xl border bg-background"
              />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-muted/30">
      <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              My Orders
            </h1>

            <p className="mt-2 text-muted-foreground">
              Track and manage your recent orders.
            </p>
          </div>

          <div className="text-sm text-muted-foreground">
            {orders.length}{" "}
            {orders.length === 1 ? "order" : "orders"}
          </div>
        </div>

        {/* Empty */}
        {error ? (
          <div className="mt-10 rounded-2xl border bg-background p-6" role="alert">
            <p className="text-destructive">{error}</p>
            {needsLogin ? (
              <Link className="mt-4 inline-block underline" href="/login">Sign in</Link>
            ) : (
              <Button className="mt-4" onClick={() => window.location.reload()}>Try again</Button>
            )}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-10 rounded-2xl border bg-background px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <Package className="h-6 w-6 text-muted-foreground" />
            </div>

            <h2 className="mt-5 text-lg font-semibold">
              No orders yet
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Once you place an order, you can track it here.
            </p>

            <Button className="mt-6">
              <Link href="/products">
                Browse Jerseys
              </Link>
            </Button>
          </div>
        ) : (
          /* Orders */
          <div className="mt-8 space-y-5">
            {orders.map((order) => {
              const firstItem = order.items[0];

              const itemName =
  firstItem?.product?.name ??
  firstItem?.itemName ??
  firstItem?.jerseyTemplate?.name ??
  "Custom Jersey";

const imagePath =
  firstItem?.product?.image ??
  firstItem?.previewImageUrl ??
  firstItem?.jerseyTemplate?.thumbnail ??
  null;

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5000";

const imageUrl = imagePath
  ? imagePath.startsWith("http")
    ? imagePath
    : `${apiUrl.replace(/\/$/, "")}/${imagePath.replace(/^\//, "")}`
  : null;

              return (
                <div
                  key={order.id}
                  className="overflow-hidden rounded-2xl border bg-background shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* Order Header */}
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="font-semibold">
                          {order.orderNumber}
                        </h2>

                        <Badge
                        className={getStatusClass(order.status)}
                        >
                        {order.status}
                        </Badge>
                      </div>

                      <p className="mt-2 text-sm text-muted-foreground">
                        {new Date(
                          order.createdAt
                        ).toLocaleDateString("en-MY", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                    >
                      <Link href={`/orders/${order.id}`}>
                        View Details
                      </Link>
                    </Button>
                  </div>

                  <Separator />

                  {/* Product Preview */}
                  <div className="flex items-center gap-4 p-5 sm:p-6">
                    {imageUrl ? (
                        <img
                        src={imageUrl}
                        alt={firstItem.product?.name ??
firstItem.itemName ??
firstItem.jerseyTemplate?.name ??
"Custom Jersey"}
                        className="h-16 w-16 shrink-0 rounded-xl bg-muted object-contain"
                        />
                    ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-muted">
                        <Package className="h-6 w-6 text-muted-foreground" />
                        </div>
                    )}

                    <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                        {firstItem?.product?.name ??
  firstItem?.itemName ??
  firstItem?.jerseyTemplate?.name ??
  "Custom Jersey"}
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                        {firstItem
                            ? `Size: ${firstItem.size} × ${firstItem.quantity}`
                            : `${order.items.length} items`}
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                        {order.items.length}{" "}
                        {order.items.length === 1 ? "item" : "items"}
                        </p>
                    </div>

                    <div className="text-right">
                        <p className="text-sm text-muted-foreground">
                        Total
                        </p>

                        <p className="mt-1 text-lg font-bold">
                        RM {Number(order.total).toFixed(2)}
                        </p>
                    </div>
                    </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}