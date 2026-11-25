"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertCircle, ArrowUpRight, Banknote, Clock3, Loader2, Package, RefreshCw, Shirt, ShoppingCart, Truck, Users } from "lucide-react";
import { getAdminDashboard, type DashboardData } from "@/lib/api/admin-dashboard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const money = (value: string | number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 2 }).format(Number(value));
const counts = (value: number) => new Intl.NumberFormat("en-MY").format(value);
const statuses = ["PENDING", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"] as const;
const colors = { PENDING: "bg-amber-400", CONFIRMED: "bg-blue-500", PROCESSING: "bg-violet-500", COMPLETED: "bg-emerald-500", CANCELLED: "bg-rose-400" };

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try { const result = await getAdminDashboard(controller.signal); if (!controller.signal.aborted) setData(result); }
      catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load dashboard"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [refresh]);
  const admin = data?.role === "ADMIN" ? data : null;
  const metrics = data ? admin ? [
    { label: "Paid order revenue", value: money(admin.metrics.revenue), note: `${counts(admin.metrics.paidOrders)} paid orders · all time`, icon: Banknote, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
    { label: "Total orders", value: counts(admin.metrics.orders), note: "All orders, including cancelled", icon: ShoppingCart, tone: "bg-blue-500/10 text-blue-700 dark:text-blue-400" },
    { label: "Customers", value: counts(admin.metrics.customers), note: "Registered customer accounts", icon: Users, tone: "bg-violet-500/10 text-violet-700 dark:text-violet-400" },
    { label: "Products", value: counts(data.inventory.products), note: `${data.inventory.customJerseysOrdered} custom jerseys ordered`, icon: Package, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  ] : [
    { label: "Products", value: counts(data.inventory.products), note: "Products in your catalogue", icon: Package, tone: "bg-blue-500/10 text-blue-700 dark:text-blue-400" },
    { label: "Custom jerseys", value: counts(data.inventory.customJerseysOrdered), note: "Customer-designed jerseys ordered", icon: Shirt, tone: "bg-violet-500/10 text-violet-700 dark:text-violet-400" },
    { label: "Low-stock variants", value: counts(data.inventory.lowStockCount), note: "Variants with 5 or fewer units", icon: AlertCircle, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  ] : [];
  const maxRevenue = admin ? Math.max(1, ...admin.revenueTrend.map(item => Number(item.total))) : 1;
  return <div className="space-y-6">
    <div className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><div><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary"><Activity className="size-4" />Lakoh Sport · Office</p><h1 className="text-3xl font-bold tracking-tight">Your store at a glance</h1><p className="mt-2 text-sm text-muted-foreground">{data?.role === "SALES_ADMIN" ? "Keep your catalogue ready and your inventory moving." : "Track sales, follow up on orders and keep your store moving."}</p></div><Button variant="outline" disabled={loading} onClick={() => { setLoading(true); setError(""); setRefresh(value => value + 1); }}>{loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh data</Button></div>
      {data && <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground"><span className="size-1.5 rounded-full bg-emerald-500" />Last updated {new Date(data.updatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" })} MYT{loading ? " · Refreshing…" : ""}</p>}
    </div>
    {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" />{error}{data && " Showing the last loaded data."}</div>}
    {!data && loading ? <div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map(item => <div key={item} className="h-36 animate-pulse rounded-xl border bg-muted/50" />)}<span className="sr-only">Loading dashboard...</span></div> : data && <>
      <div className={`grid gap-4 sm:grid-cols-2 ${admin ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>{metrics.map(item => <Card key={item.label} className="gap-3 overflow-hidden py-5 shadow-sm"><CardHeader className="flex flex-row items-center justify-between"><CardTitle className="text-sm font-medium text-muted-foreground">{item.label}</CardTitle><div className={`rounded-xl p-2.5 ${item.tone}`}><item.icon className="size-5" /></div></CardHeader><CardContent><p className="text-3xl font-bold tracking-tight tabular-nums">{item.value}</p><p className="mt-2 text-xs text-muted-foreground">{item.note}</p></CardContent></Card>)}</div>
      {admin && <>
        <div className="grid gap-4 sm:grid-cols-2"><Link href="/office/orders" className="flex items-center justify-between rounded-xl border bg-background p-4 transition-colors hover:bg-muted/40"><div className="flex items-center gap-3"><div className="rounded-lg bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400"><Clock3 className="size-5" /></div><div><p className="text-sm font-medium">Awaiting payment</p><p className="text-xs text-muted-foreground">Unpaid orders, excluding cancellations</p></div></div><span className="text-2xl font-semibold tabular-nums">{admin.metrics.unpaid}</span></Link><Link href="/office/orders" className="flex items-center justify-between rounded-xl border bg-background p-4 transition-colors hover:bg-muted/40"><div className="flex items-center gap-3"><div className="rounded-lg bg-blue-500/10 p-2 text-blue-600 dark:text-blue-400"><Truck className="size-5" /></div><div><p className="text-sm font-medium">Awaiting shipment</p><p className="text-xs text-muted-foreground">Paid orders ready for fulfilment</p></div></div><span className="text-2xl font-semibold tabular-nums">{admin.metrics.awaitingShipment}</span></Link></div>
        <div className="grid items-stretch gap-6 xl:grid-cols-[2fr_1fr]">
          <Card><CardHeader><CardTitle>Revenue overview</CardTitle><p className="text-sm text-muted-foreground">Paid order totals by month placed · MYR · last 6 months</p></CardHeader><CardContent>
            <div className="grid h-60 grid-cols-6 items-end gap-3 border-b pt-8" role="img" aria-label={admin.revenueTrend.map(item => `${item.label}: ${money(item.total)}`).join("; ")}>{admin.revenueTrend.map(item => <div key={item.label} className="flex h-full flex-col justify-end gap-2 text-center"><span className="text-[10px] text-muted-foreground sm:text-xs">{money(item.total)}</span><div title={`${item.label}: ${money(item.total)}`} className="mx-auto w-full max-w-16 rounded-t-md bg-gradient-to-t from-primary to-primary/65" style={{ height: `${Math.max(Number(item.total) > 0 ? 2 : 0, Number(item.total) / maxRevenue * 75)}%` }} /></div>)}</div>
            <div className="mt-3 grid grid-cols-6 gap-3 text-center text-xs text-muted-foreground">{admin.revenueTrend.map(item => <span key={item.label}>{item.label}</span>)}</div><p className="mt-5 text-xs text-muted-foreground">Unpaid, failed and refunded orders are excluded. The current month is still in progress. Month boundaries use Malaysia time.</p>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Order pipeline</CardTitle><p className="text-sm text-muted-foreground">All-time order distribution</p></CardHeader><CardContent className="space-y-5">{statuses.map(status => { const count = admin.statusCounts.find(item => item.status === status)?.count || 0; return <div key={status}><div className="mb-2 flex justify-between text-sm"><span className="capitalize">{status.toLowerCase()}</span><span className="font-medium tabular-nums">{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${colors[status]}`} style={{ width: `${admin.metrics.orders ? count / admin.metrics.orders * 100 : 0}%` }} /></div></div>; })}</CardContent></Card>
        </div>
      </>}
      <div className={`grid items-start gap-6 ${admin ? "xl:grid-cols-[2fr_1fr]" : "lg:grid-cols-2"}`}>
        {admin && <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><div><CardTitle>Recent orders</CardTitle><p className="mt-1 text-sm text-muted-foreground">The latest activity from your customers</p></div><Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/office/orders" />}>View all<ArrowUpRight className="ml-1 size-4" /></Button></CardHeader><CardContent><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Order / Customer</TableHead><TableHead>Total</TableHead><TableHead>Payment</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{admin.recentOrders.length === 0 ? <TableRow><TableCell colSpan={4} className="h-28 text-center text-muted-foreground">No orders yet. New orders will appear here.</TableCell></TableRow> : admin.recentOrders.map(order => <TableRow key={order.id}><TableCell><Link href={`/office/orders/${order.id}`} className="font-medium hover:underline">{order.orderNumber}</Link><p className="mt-1 text-xs text-muted-foreground">{order.customer.name} · {new Date(order.createdAt).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short" })}</p></TableCell><TableCell className="whitespace-nowrap font-medium">{money(order.total)}</TableCell><TableCell><Badge variant={order.paymentStatus === "PAID" ? "default" : order.paymentStatus === "FAILED" ? "destructive" : "secondary"}>{order.paymentStatus}</Badge></TableCell><TableCell><Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "COMPLETED" ? "default" : "outline"}>{order.status}</Badge></TableCell></TableRow>)}</TableBody></Table></div></CardContent></Card>}
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><Package className="size-5" />Inventory watch</CardTitle><p className="text-sm text-muted-foreground">{data.inventory.lowStockCount} variant{data.inventory.lowStockCount === 1 ? "" : "s"} with 5 or fewer units</p></CardHeader><CardContent className="space-y-4">{data.inventory.lowStock.length === 0 ? <p className="py-6 text-sm text-muted-foreground">No low-stock variants to show.</p> : data.inventory.lowStock.map(item => <Link key={item.id} href={`/office/products/${item.productId}`} className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.product.name}</p><p className="mt-1 text-xs text-muted-foreground">{item.color ? `${item.color} · ` : ""}Size {item.size}</p></div><Badge variant={item.stock <= 0 ? "destructive" : "secondary"}>{item.stock <= 0 ? "Out of stock" : `${item.stock} left`}</Badge></Link>)}<Button className="w-full" variant="outline" nativeButton={false} render={<Link href="/office/products" />}>Manage products<ArrowUpRight className="ml-2 size-4" /></Button></CardContent></Card>
        {!admin && <Card><CardHeader><CardTitle>Catalogue workspace</CardTitle><p className="text-sm text-muted-foreground">Keep your products and custom jerseys up to date.</p></CardHeader><CardContent className="space-y-3"><Button className="w-full justify-between" variant="outline" nativeButton={false} render={<Link href="/office/products" />}>Browse products<ArrowUpRight className="size-4" /></Button></CardContent></Card>}
      </div>
    </>}
  </div>;
}
