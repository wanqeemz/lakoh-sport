"use client";

import { useEffect, useState } from "react";

import { getMyOrders } from "@/lib/api/orders";

export default function OrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const token = localStorage.getItem("customerToken");

        if (!token) {
          window.location.href = "/login";
          return;
        }

        const result = await getMyOrders(token);

        setOrders(result.data);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load orders"
        );
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, []);

  if (loading) {
    return <div className="p-6">Loading orders...</div>;
  }

  if (error) {
    return (
      <div className="p-6 text-destructive">
        {error}
      </div>
    );
  }

  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">
        My Orders
      </h1>

      {orders.length === 0 ? (
        <p className="mt-4 text-muted-foreground">
          You don't have any orders yet.
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-lg border p-4"
            >
              <p className="font-semibold">
                {order.orderNumber}
              </p>

              <p className="text-sm text-muted-foreground">
                Status: {order.status}
              </p>

              <p className="mt-2">
                Total: RM {Number(order.total).toFixed(2)}
              </p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}