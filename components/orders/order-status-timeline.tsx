
"use client";

import type {
  OrderStatus,
  OrderStatusHistory,
} from "@/lib/types/order";
import { Check } from "lucide-react";

type OrderStatusTimelineProps = {
  status: OrderStatus;
  statusHistory: OrderStatusHistory[];
};

const steps: {
  status: Exclude<OrderStatus, "CANCELLED">;
  title: string;
  description: string;
}[] = [
  {
    status: "PENDING",
    title: "Order Placed",
    description: "Your order has been received.",
  },
  {
    status: "CONFIRMED",
    title: "Order Confirmed",
    description: "Your order has been accepted.",
  },
  {
    status: "PROCESSING",
    title: "Processing",
    description: "Your jersey is being prepared.",
  },
  {
    status: "COMPLETED",
    title: "Completed",
    description: "Your order has been completed.",
  },
];

function formatTimestamp(timestamp: string) {
  return new Intl.DateTimeFormat("en-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(timestamp));
}

export function OrderStatusTimeline({
  status,
  statusHistory,
}: OrderStatusTimelineProps) {
  if (status === "CANCELLED") {
    const cancelledRecord = statusHistory.find(
      (record) => record.status === "CANCELLED"
    );

    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
        <p className="font-semibold text-red-700 dark:text-red-400">
          Order Cancelled
        </p>

        <p className="mt-1 text-sm text-red-600 dark:text-red-300">
          This order has been cancelled.
        </p>

        {cancelledRecord && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-300">
            {formatTimestamp(cancelledRecord.createdAt)}
          </p>
        )}
      </div>
    );
  }

  const currentIndex = steps.findIndex(
    (step) => step.status === status
  );

  return (
    <div className="space-y-0">
      {steps.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = index === currentIndex;
        const isReached = index <= currentIndex;

        const historyRecord = statusHistory.find(
          (record) => record.status === step.status
        );

        return (
          <div key={step.status} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                  isReached
                    ? "border-green-600 bg-green-600 text-white"
                    : "border-muted-foreground/30 bg-background text-muted-foreground"
                }`}
              >
                {isComplete ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <span className="text-xs font-semibold">
                    {index + 1}
                  </span>
                )}
              </div>

              {index < steps.length - 1 && (
                <div
                  className={`my-1 min-h-10 w-0.5 ${
                    isComplete
                      ? "bg-green-600"
                      : "bg-muted-foreground/20"
                  }`}
                />
              )}
            </div>

            <div className="pb-8">
              <p
                className={`font-semibold ${
                  isCurrent || isReached
                    ? "text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                {step.title}

                {isCurrent && (
                  <span className="ml-2 text-xs font-medium text-green-700 dark:text-green-400">
                    Current
                  </span>
                )}
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                {step.description}
              </p>

              {historyRecord && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatTimestamp(historyRecord.createdAt)}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
