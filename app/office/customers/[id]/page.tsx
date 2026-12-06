"use client";
// OFFICE - BUTIRAN PELANGGAN: maklumat, pesanan dan kemas kini akaun.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2, RefreshCw, ShoppingCart, User } from "lucide-react";
import { adminCustomerToken, getAdminCustomer, updateAdminCustomer, type CustomerDetail } from "@/lib/api/admin-customers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const currency = (value: string | number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(value));
const date = (value: string) => new Date(value).toLocaleDateString("en-MY", { dateStyle: "medium" });

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [refresh, setRefresh] = useState(0);
  // Muat butiran pelanggan.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid customer ID");
        const result = await getAdminCustomer(adminCustomerToken(), id, page, controller.signal);
        if (controller.signal.aborted) return;
        if (!result.data || !Array.isArray(result.data.orders) || !result.pagination) throw new Error("Unexpected customer response from the server");
        setCustomer(result.data); setPages(Math.max(1, result.pagination.totalPages));
      } catch (err) { if (!controller.signal.aborted) { setError(err instanceof Error ? err.message : "Unable to load customer"); setCustomer(null); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [id, page, refresh]);
  function reload() { setLoading(true); setError(""); setRefresh(value => value + 1); }
  // Simpan perubahan maklumat pelanggan.
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setSaveError(""); setNotice("");
    try {
      const result = await updateAdminCustomer(adminCustomerToken(), id, { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || null });
      setCustomer(current => current ? { ...current, ...result.data } : current);
      setEditing(false); setNotice("Customer profile updated successfully.");
    } catch (err) { setSaveError(err instanceof Error ? err.message : "Unable to update customer"); }
    finally { setSaving(false); }
  }
  return <div className="space-y-6">
    <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/office/customers" />}><ArrowLeft className="mr-2 size-4" />Back to Customers</Button>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight">Customer Details</h1><p className="text-sm text-muted-foreground">Review customer information and order history.</p></div><Button variant="outline" onClick={reload} disabled={loading || editing}>{loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh</Button></div>
    {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" />{error}</div>}
    {notice && <p role="status" className="rounded-md border bg-muted p-3 text-sm">{notice}</p>}
    {loading ? <div role="status" className="py-16 text-center"><Loader2 className="mr-2 inline size-5 animate-spin" />Loading customer...</div> : customer && <>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card><CardHeader className="flex flex-row items-center justify-between"><CardTitle className="flex items-center gap-2"><User className="size-5" />Customer Profile</CardTitle>{!editing && <Button variant="outline" size="sm" onClick={() => { setForm({ name: customer.name, email: customer.email, phone: customer.phone || "" }); setSaveError(""); setNotice(""); setEditing(true); }}>Edit Profile</Button>}</CardHeader>
          <CardContent>{editing ? <form onSubmit={save} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="customer-name">Full Name</Label><Input id="customer-name" required maxLength={191} value={form.name} disabled={saving} onChange={event => setForm({ ...form, name: event.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="customer-email">Email</Label><Input id="customer-email" required type="email" maxLength={191} value={form.email} disabled={saving} onChange={event => setForm({ ...form, email: event.target.value })} /><p className="text-xs text-muted-foreground">Changing this address changes the customer’s sign-in email.</p></div>
            <div className="space-y-2"><Label htmlFor="customer-phone">Phone</Label><Input id="customer-phone" type="tel" maxLength={30} value={form.phone} disabled={saving} onChange={event => setForm({ ...form, phone: event.target.value })} /></div>
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
            <div className="flex gap-2"><Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 size-4 animate-spin" />}{saving ? "Saving..." : "Save Changes"}</Button><Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button></div>
          </form> : <dl className="grid gap-5 sm:grid-cols-2">{[["Full Name", customer.name], ["Email", customer.email], ["Phone", customer.phone || "—"], ["Customer ID", `#${customer.id}`], ["Joined", date(customer.createdAt)], ["Last Updated", date(customer.updatedAt)]].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>)}</dl>}</CardContent>
        </Card>
        <Card><CardHeader><CardTitle>Order Summary</CardTitle></CardHeader><CardContent className="space-y-6"><div><p className="text-sm text-muted-foreground">Total Orders</p><p className="mt-1 text-2xl font-bold">{customer.orderCount}</p></div><div><p className="text-sm text-muted-foreground">Paid Order Total</p><p className="mt-1 text-2xl font-bold">{currency(customer.paidTotal)}</p><p className="mt-1 text-xs text-muted-foreground">Orders currently marked as paid.</p></div></CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><ShoppingCart className="size-5" />Order History</CardTitle><p className="text-sm text-muted-foreground">{customer.orderCount} order{customer.orderCount === 1 ? "" : "s"} found</p></CardHeader><CardContent>
        <div className="overflow-x-auto"><Table><TableHeader><TableRow>{["Order", "Date", "Total", "Payment", "Status", "Action"].map(label => <TableHead key={label} className={label === "Action" ? "text-right" : ""}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{customer.orders.length === 0 ? <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">This customer has not placed any orders.</TableCell></TableRow> : customer.orders.map(order => <TableRow key={order.id}><TableCell className="font-medium">{order.orderNumber}</TableCell><TableCell className="whitespace-nowrap">{date(order.createdAt)}</TableCell><TableCell className="whitespace-nowrap">{currency(order.total)}</TableCell><TableCell><Badge variant={order.paymentStatus === "PAID" ? "default" : order.paymentStatus === "FAILED" ? "destructive" : order.paymentStatus === "REFUNDED" ? "outline" : "secondary"}>{order.paymentStatus}</Badge></TableCell><TableCell><Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "PENDING" ? "secondary" : order.status === "PROCESSING" ? "outline" : "default"}>{order.status}</Badge></TableCell><TableCell className="text-right"><Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/office/orders/${order.id}`} />}>View</Button></TableCell></TableRow>)}</TableBody></Table></div>
        <div className="mt-4 flex items-center justify-between border-t pt-4"><p className="text-sm text-muted-foreground">Page {page} of {pages}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1 || editing} onClick={() => { setPage(page - 1); setLoading(true); }}>Previous</Button><Button variant="outline" size="sm" disabled={page >= pages || editing} onClick={() => { setPage(page + 1); setLoading(true); }}>Next</Button></div></div>
      </CardContent></Card>
    </>}
  </div>;
}
