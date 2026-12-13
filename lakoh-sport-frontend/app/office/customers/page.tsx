"use client";
// OFFICE - SENARAI PELANGGAN dengan carian dan halaman.

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, RefreshCw, Users } from "lucide-react";
import { getAdminCustomers, adminCustomerToken, type CustomerSummary } from "@/lib/api/admin-customers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  // Muat senarai pelanggan.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await getAdminCustomers(adminCustomerToken(), page, filter, controller.signal);
        if (controller.signal.aborted) return;
        if (!Array.isArray(result.data) || !result.pagination) throw new Error("Unexpected customer response from the server");
        if (page > Math.max(1, result.pagination.totalPages)) { setPage(Math.max(1, result.pagination.totalPages)); return; }
        setCustomers(result.data); setTotal(result.pagination.total); setPages(Math.max(1, result.pagination.totalPages));
      } catch (err) {
        if (!controller.signal.aborted) { setError(err instanceof Error ? err.message : "Unable to load customers"); setCustomers([]); setTotal(0); setPages(1); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [page, filter, refresh]);
  function reload() { setLoading(true); setError(""); setRefresh(value => value + 1); }
  function changePage(next: number) { setLoading(true); setError(""); setPage(next); }
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-2xl font-bold tracking-tight">Customers</h1><p className="text-sm text-muted-foreground">Manage customer profiles and review their order history.</p></div>
      <Button variant="outline" onClick={reload} disabled={loading}>{loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}Refresh</Button>
    </div>
    <Card>
      <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div><CardTitle className="flex items-center gap-2"><Users className="size-5" />All Customers</CardTitle><p className="mt-1 text-sm text-muted-foreground" aria-live="polite">{total} customer{total === 1 ? "" : "s"} found</p></div>
        <form className="flex w-full gap-2 sm:w-auto" onSubmit={event => { event.preventDefault(); setLoading(true); setError(""); setPage(1); setFilter(search.trim()); setRefresh(value => value + 1); }}>
          <Input aria-label="Search customers by name, email or phone" placeholder="Name, email or phone" maxLength={150} value={search} onChange={event => setSearch(event.target.value)} className="sm:w-64" />
          <Button type="submit" variant="outline" disabled={loading}>Search</Button>
          {(search || filter) && <Button type="button" variant="ghost" disabled={loading} onClick={() => { setSearch(""); setFilter(""); setPage(1); reload(); }}>Clear</Button>}
        </form>
      </CardHeader>
      <CardContent>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Phone</TableHead><TableHead>Joined</TableHead><TableHead>Orders</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
          <TableBody>{loading || error || customers.length === 0 ? <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground">{loading ? <><Loader2 className="mr-2 inline size-4 animate-spin" />Loading customers...</> : error ? "Customers could not be loaded." : filter ? "No customers match your search." : "No customers found."}</TableCell></TableRow> : customers.map(customer => <TableRow key={customer.id}>
            <TableCell><div className="font-medium">{customer.name}</div><div className="text-xs text-muted-foreground">{customer.email}</div></TableCell><TableCell>{customer.phone || "—"}</TableCell><TableCell className="whitespace-nowrap">{new Date(customer.createdAt).toLocaleDateString("en-MY", { dateStyle: "medium" })}</TableCell><TableCell>{customer._count.orders}</TableCell><TableCell className="text-right"><Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/office/customers/${customer.id}`} />}>View</Button></TableCell>
          </TableRow>)}</TableBody></Table></div>
        <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">Page {page} of {pages}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={loading || !!error || page <= 1} onClick={() => changePage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={loading || !!error || page >= pages} onClick={() => changePage(page + 1)}>Next</Button></div></div>
      </CardContent>
    </Card>
  </div>;
}
