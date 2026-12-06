"use client";
// HALAMAN PROFIL - PESANAN saya, dibahagikan mengikut tab status.

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Package, Search, Store } from "lucide-react";

import { ORDER_TABS, STAGE_LABEL, STAGE_STYLE, isOrderTab, orderStage } from "@/components/account/order-tabs";
import { Button } from "@/components/ui/button";
import { getAllMyOrders, OrderApiError } from "@/lib/api/orders";
import type { Order, OrderItem } from "@/lib/types/order";
import { cn } from "@/lib/utils";
import { BlurImage } from "@/components/products/blur-image";

const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000").replace(/\/$/, "");
const money = (value: string | number) => `RM ${Number(value).toFixed(2)}`;
const SHOWN_ITEMS = 2;

function itemName(item: OrderItem) {
  return item.product?.name ?? item.itemName ?? item.jerseyTemplate?.name ?? "Custom Jersey";
}
function itemImage(item: OrderItem) {
  const path = item.product?.image ?? item.previewImageUrl ?? item.jerseyTemplate?.thumbnail ?? null;
  if (!path) return null;
  return path.startsWith("http") ? path : `${API}/${path.replace(/^\//, "")}`;
}
function itemDetail(item: OrderItem) {
  if (item.players?.length) return `Custom jersey · ${item.players.length} player${item.players.length > 1 ? "s" : ""}`;
  // Custom jerseys store a size summary such as "M×3, L×2".
  if (item.size.includes("×")) return `Custom jersey · sizes ${item.size}`;
  return item.color ? `${item.color} · Size ${item.size}` : `Size ${item.size}`;
}

// Kad ringkasan satu pesanan.
function OrderCard({ order }: { order: Order }) {
  const stage = orderStage(order);
  const shown = order.items.slice(0, SHOWN_ITEMS);
  const more = order.items.length - shown.length;
  const date = new Date(order.createdAt).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });

  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Store className="size-4 text-brand-strong" />
          <span className="font-heading text-base font-bold uppercase">Lakoh Sport</span>
          <span className="text-muted-foreground">·</span>
          <span className="truncate font-mono text-xs text-muted-foreground">{order.orderNumber}</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted-foreground">{date}</span>
          <span className={cn("rounded-full px-2.5 py-1 font-semibold uppercase tracking-wide", STAGE_STYLE[stage])}>{STAGE_LABEL[stage]}</span>
        </div>
      </header>

      <Link href={`/orders/${order.id}`} className="block divide-y transition-colors hover:bg-muted/40">
        {shown.map((item) => {
          const image = itemImage(item);
          return (
            <div key={item.id} className="flex items-center gap-4 px-5 py-4">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
                {image ? (
                  <BlurImage src={image} alt="" className="h-full w-full" />
                ) : (
                  <Package className="size-7 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{itemName(item)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{itemDetail(item)}</p>
                <p className="mt-0.5 text-sm">× {item.quantity}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold">{money(Number(item.price) * item.quantity)}</p>
            </div>
          );
        })}
        {more > 0 && (
          <p className="flex items-center justify-center gap-1 px-5 py-2.5 text-xs text-muted-foreground">
            and {more} more item{more > 1 ? "s" : ""} <ChevronRight className="size-3" />
          </p>
        )}
      </Link>

      <footer className="flex flex-col gap-3 border-t bg-muted/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {stage === "to-pay"
            ? "Complete payment so we can start on your order."
            : stage === "shipped" && order.courierName
              ? `On the way with ${order.courierName}${order.trackingNumber ? ` · ${order.trackingNumber}` : ""}`
              : `${order.items.length} item${order.items.length > 1 ? "s" : ""}`}
        </p>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <p className="text-sm">
            Order total: <span className="font-heading text-2xl font-bold">{money(order.total)}</span>
          </p>
          {stage === "to-pay" && (
            <Button variant="brand" size="lg" nativeButton={false} render={<Link href={`/payment/${order.id}`} />}>
              Pay now
            </Button>
          )}
          <Button variant="outline" size="lg" nativeButton={false} render={<Link href={`/orders/${order.id}`} />}>
            View details
          </Button>
        </div>
      </footer>
    </article>
  );
}

// Senarai pesanan dengan tab status.
function OrdersView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab = isOrderTab(tabParam) ? tabParam : "all";

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);

  // Muat semua pesanan pelanggan.
  useEffect(() => {
    let active = true;
    async function load() {
      const token = localStorage.getItem("customerToken");
      if (!token) return;
      try {
        const all = await getAllMyOrders(token);
        if (active) setOrders(all);
      } catch (err) {
        if (!active) return;
        if (err instanceof OrderApiError && err.status === 401) {
          localStorage.removeItem("customerToken");
          router.replace("/login?redirect=/profile/orders");
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load orders. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refresh, router]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: orders.length };
    for (const order of orders) {
      const stage = orderStage(order);
      result[stage] = (result[stage] ?? 0) + 1;
    }
    return result;
  }, [orders]);

  const search = query.trim().toLowerCase();
  const visible = orders.filter(
    (order) =>
      (tab === "all" || orderStage(order) === tab) &&
      (!search || order.orderNumber.toLowerCase().includes(search) || order.items.some((item) => itemName(item).toLowerCase().includes(search)))
  );

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <nav aria-label="Order status" className="no-scrollbar flex overflow-x-auto">
          {ORDER_TABS.map((item) => {
            const active = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => router.replace(item.key === "all" ? pathname : `${pathname}?tab=${item.key}`, { scroll: false })}
                className={cn(
                  "relative flex-1 shrink-0 whitespace-nowrap px-4 py-3.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                  active && "text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-brand-strong"
                )}
              >
                {item.label}
                {!!counts[item.key] && item.key !== "all" && (
                  <span className={cn("ml-1.5 rounded-full px-1.5 text-xs", active ? "bg-brand text-brand-foreground" : "bg-muted")}>{counts[item.key]}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Search */}
      <label className="flex items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm shadow-sm focus-within:ring-2 focus-within:ring-ring/50">
        <Search className="size-4 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by order number or product name"
          className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </label>

      {loading ? (
        <div className="space-y-4" role="status">
          {[1, 2].map((item) => (
            <div key={item} className="h-56 animate-pulse rounded-2xl border bg-card" />
          ))}
          <span className="sr-only">Loading orders...</span>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border bg-card p-6">
          <p className="text-destructive">{error}</p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => {
              setError("");
              setLoading(true);
              setRefresh((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border bg-card px-6 py-16 text-center shadow-sm">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-muted">
            <Package className="size-7 text-muted-foreground" />
          </span>
          <h2 className="mt-5 font-heading text-2xl font-bold uppercase">{orders.length ? "No orders here" : "No orders yet"}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            {orders.length ? "Try another tab or search." : "Once you place an order, you can track it here."}
          </p>
          {!orders.length && (
            <Button className="mt-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/products" />}>
              Go to Shop
            </Button>
          )}
        </div>
      ) : (
        visible.map((order) => <OrderCard key={order.id} order={order} />)
      )}
    </div>
  );
}

export default function MyOrdersPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border bg-card" />}>
      <OrdersView />
    </Suspense>
  );
}
