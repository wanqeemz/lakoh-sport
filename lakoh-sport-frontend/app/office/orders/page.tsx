"use client";
// OFFICE - SENARAI PESANAN dengan tapisan status, carian dan halaman.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Loader2,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";

import {
  getAdminOrders,
  type AdminOrder,
  type OrderStatus,
} from "@/lib/api/admin-orders";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { STEP_INFO, orderStep } from "@/lib/order-progress";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "COMPLETED",
  "CANCELLED",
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

/** Where the order is: Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered. */
function StepBadge({ order }: { order: AdminOrder }) {
  const step = orderStep(order);
  if (!step) return <Badge variant="destructive">CANCELLED</Badge>;
  return <Badge variant={step === "DELIVERED" ? "default" : step === "PENDING" ? "secondary" : "outline"}>{STEP_INFO[step].label.toUpperCase()}</Badge>;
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

// Komponen utama halaman senarai pesanan.
export default function OrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<OrderStatus | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  // Muat senarai pesanan.
  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("adminToken");

      if (!token) {
        throw new Error("Admin token not found. Please sign in again.");
      }

      const result = await getAdminOrders(
        token,
        page,
        10,
        status === "ALL" ? undefined : status
      );

      if (!Array.isArray(result.data)) {
        throw new Error("Unexpected order response from the server.");
      }

      setOrders(result.data);
      setTotalPages(Math.max(1, result.pagination.totalPages));
      setTotalOrders(result.pagination.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load orders."
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data from the API
    void loadOrders();
  }, [loadOrders, refreshKey]); // refreshKey berubah = muat semula

  function handleStatusChange(value: string) {
    setStatus(value as OrderStatus | "ALL");
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
          <p className="text-sm text-muted-foreground">
            Manage customer orders and fulfilment status.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 size-4" />
          )}
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="size-5" />
              All Orders
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalOrders} order{totalOrders === 1 ? "" : "s"} found
            </p>
          </div>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
            aria-label="Filter orders by status"
          >
            <option value="ALL">All statuses</option>
            {ORDER_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </CardHeader>

        <CardContent>
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center">
                      <Loader2 className="mr-2 inline size-4 animate-spin" />
                      Loading orders...
                    </TableCell>
                  </TableRow>
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      Orders could not be loaded.
                    </TableCell>
                  </TableRow>
                ) : orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      No orders found.
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-medium">
                        {order.orderNumber}
                      </TableCell>

                      <TableCell>
                        <div className="font-medium">
                          {order.customer.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {order.customer.email}
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        {formatDate(order.createdAt)}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        {formatCurrency(order.total)}
                      </TableCell>

                      <TableCell>
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </TableCell>

                      <TableCell>
                        <StepBadge order={order} />
                      </TableCell>

                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          <Link href={`/office/orders/${order.id}`}>
                            {/* <Eye className="mr-2 size-4" /> */}
                            View
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </p>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={loading || page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={loading || page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}