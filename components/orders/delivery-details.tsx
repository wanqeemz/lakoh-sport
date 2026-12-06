// Butiran penghantaran (nama, telefon, alamat).
import { MapPin, MessageSquareText, Phone, UserRound } from "lucide-react";

import { cn } from "@/lib/utils";

export type DeliveryFields = {
  shippingName?: string | null;
  shippingPhone?: string | null;
  shippingAddress?: string | null;
  shippingPostcode?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  orderNotes?: string | null;
};

/** "No 1, Jalan Satu\n71000 Port Dickson\nNegeri Sembilan" */
export function deliveryLines(order: DeliveryFields): string[] {
  return [
    order.shippingAddress,
    [order.shippingPostcode, order.shippingCity].filter(Boolean).join(" "),
    order.shippingState,
  ].filter((line): line is string => !!line && line.trim() !== "");
}

/**
 * Recipient, phone, delivery address and the customer's note for an order.
 * `fallback` is used for older orders that have no recipient saved
 * (e.g. the account name and phone).
 */
export function DeliveryDetails({
  order,
  fallback,
  className,
  compact,
}: {
  order: DeliveryFields;
  fallback?: { name?: string | null; phone?: string | null };
  className?: string;
  /** Plain layout for print. */
  compact?: boolean;
}) {
  const name = order.shippingName || fallback?.name;
  const phone = order.shippingPhone || fallback?.phone;
  const lines = deliveryLines(order);

  if (!lines.length && !name && !phone) {
    return <p className={cn("text-sm text-muted-foreground", className)}>No delivery address was saved for this order.</p>;
  }

  const row = "flex items-start gap-2.5";
  const icon = cn("mt-0.5 size-4 shrink-0", compact ? "text-black" : "text-brand-strong");

  return (
    <div className={cn("space-y-2.5 text-sm", className)}>
      {name && (
        <p className={row}>
          <UserRound className={icon} />
          <span className="font-semibold">{name}</span>
        </p>
      )}
      {phone && (
        <p className={row}>
          <Phone className={icon} />
          {compact ? <span>{phone}</span> : <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="underline-offset-4 hover:underline">{phone}</a>}
        </p>
      )}
      {lines.length > 0 && (
        <p className={row}>
          <MapPin className={icon} />
          <span className="whitespace-pre-line">{lines.join("\n")}</span>
        </p>
      )}
      {order.orderNotes && (
        <div className={cn("flex items-start gap-2.5 rounded-lg p-3", compact ? "border border-black" : "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200")}>
          <MessageSquareText className={cn("mt-0.5 size-4 shrink-0", compact ? "text-black" : "text-amber-700 dark:text-amber-400")} />
          <span>
            <span className="block text-xs font-semibold uppercase tracking-wide">Customer note</span>
            <span className="whitespace-pre-line">{order.orderNotes}</span>
          </span>
        </div>
      )}
    </div>
  );
}
