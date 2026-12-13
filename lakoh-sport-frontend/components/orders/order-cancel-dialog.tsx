// DIALOG BATAL PESANAN oleh pelanggan.

"use client";

import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { cancelMyOrder, getMyOrder } from "@/lib/api/orders";
import { toast } from "@/components/ui/toast";
import type { Order } from "@/lib/types/order";

type OrderCancelDialogProps = {
  order: Order;
  onCancelled: (updatedOrder: Order) => void;
};

export function OrderCancelDialog({
  order,
  onCancelled,
}: OrderCancelDialogProps) {
  const [open, setOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // Only unpaid orders that haven't shipped (the server checks the same).
  const canCancel =
    (order.status === "PENDING" || order.status === "CONFIRMED") &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED" &&
    order.shippingStatus === "NOT_SHIPPED";

  // Panggil API batal pesanan.
  async function handleCancel() {
    const token = localStorage.getItem("customerToken");

    if (!token) {
      toast.add({
        title: "Authentication required",
        description: "Please log in to cancel your order.",
        type: "error",
      });
      return;
    }

    try {
      setIsCancelling(true);

      await cancelMyOrder(token, order.id);

      const result = await getMyOrder(token, order.id);

      onCancelled(result.data);
      setOpen(false);

      toast.add({
        title: "Order cancelled",
        description: "Your order has been cancelled successfully.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Cancellation failed",
        description:
          error instanceof Error
            ? error.message
            : "Unable to cancel this order.",
        type: "error",
      });
    } finally {
      setIsCancelling(false);
    }
  }

  if (!canCancel) {
    return null;
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isCancelling) {
          setOpen(nextOpen);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button variant="destructive">
            {/* <XCircle className="mr-2 h-4 w-4" /> */}
            Cancel Order
          </Button>
        }
      />

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel Order</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to cancel order{" "}
            <strong className="text-foreground">
              {order.orderNumber}
            </strong>
            ? This action cannot be undone.
          </p>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isCancelling}
            >
              Keep Order
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={handleCancel}
              disabled={isCancelling}
            >
              {isCancelling ? "Cancelling..." : "Yes, Cancel Order"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
