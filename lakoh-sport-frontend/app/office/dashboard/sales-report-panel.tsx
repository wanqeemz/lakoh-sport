"use client";
// PANEL LAPORAN JUALAN: pilih bulan/tahun, papar angka, graf trend dan muat turun PDF.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowDownRight, ArrowUpRight, FileDown, Loader2, Minus, Table2, BarChart3 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { downloadSalesReport, getSalesReport, type ReportPeriod, type SalesReport } from "@/lib/api/admin-reports";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const money = (value: number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 2 }).format(value);
const short = (value: number) => (value >= 1000 ? `RM ${(value / 1000).toLocaleString("en-MY", { maximumFractionDigits: 1 })}k` : `RM ${value.toLocaleString("en-MY")}`);
const counts = (value: number) => new Intl.NumberFormat("en-MY").format(value);

// Chart series (reference palette slots 1 and 2; dark steps for the dark office theme).
const SHOP = "bg-[#257de0] dark:bg-[#338ced]";
const PITCH = "bg-[#f47230] dark:bg-[#e76624]";

/** This month in Malaysia time. */
function nowInMalaysia() {
  const local = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1 };
}

/** Tidy axis top and step (1, 2, 2.5, 5 × 10^n). */
// Kira skala paksi graf yang kemas.
function niceScale(max: number, ticks = 4) {
  if (max <= 0) return { top: ticks * 100, step: 100 };
  const raw = max / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((candidate) => candidate >= raw) ?? 10 * power;
  return { top: step * ticks, step };
}

// Papar perubahan (%) berbanding tempoh sebelumnya.
function Change({ now, before }: { now: number; before: number }) {
  if (!before && !now) return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Minus className="size-3" />No sales either period</span>;
  if (!before) return <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"><ArrowUpRight className="size-3.5" />New this period</span>;
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.5) return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Minus className="size-3" />Same as before</span>;
  const up = pct > 0;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${up ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
      {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {up ? "+" : "−"}
      {Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%
    </span>
  );
}

/**
 * Office dashboard: sales for one month or one year, compared with the period
 * before, with the daily / monthly trend, best sellers and payment methods.
 * "Download PDF" gives the same report as a file.
 */
// Komponen utama panel laporan.
export function SalesReportPanel() {
  const today = nowInMalaysia();
  const [kind, setKind] = useState<"month" | "year">("month");
  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);
  // The last answer from the server, for which period (the old figures stay on screen while the next load).
  const [result, setResult] = useState<{ key: string; report?: SalesReport; error?: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const period: ReportPeriod = useMemo(() => (kind === "month" ? { kind, year, month } : { kind, year }), [kind, year, month]);
  const key = JSON.stringify(period);

  // Muat laporan setiap kali tempoh ditukar.
  useEffect(() => {
    const controller = new AbortController();
    getSalesReport(period, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) setResult({ key, report });
      })
      .catch((err) => {
        if (!controller.signal.aborted) setResult((current) => ({ key, report: current?.report, error: err instanceof Error ? err.message : "Unable to load the report" }));
      });
    return () => controller.abort();
  }, [period, key]);

  const report = result?.report ?? null;
  const loading = result?.key !== key;
  const error = !loading && result?.error ? result.error : "";

  const firstYear = Math.min(report?.firstYear ?? today.year, today.year);
  const years = Array.from({ length: today.year - firstYear + 1 }, (_, index) => today.year - index);
  const lastMonth = year === today.year ? today.month : 12;

  // Muat turun laporan sebagai PDF.
  async function download() {
    setDownloading(true);
    try {
      const name = await downloadSalesReport(period);
      toast.add({ title: "Report downloaded", description: name, type: "success" });
    } catch (err) {
      toast.add({ title: "Unable to download the report", description: err instanceof Error ? err.message : undefined, type: "error" });
    } finally {
      setDownloading(false);
    }
  }

  const m = report?.metrics;
  const p = report?.previousMetrics;
  const tiles =
    m && p
      ? [
          { label: "Total sales", value: money(m.revenue), now: m.revenue, before: p.revenue, note: "Shop orders + pitch bookings" },
          { label: "Shop orders", value: money(m.orderRevenue), now: m.orderRevenue, before: p.orderRevenue, note: `${counts(m.paidOrders)} paid · avg ${money(m.averageOrder)}` },
          { label: "Pitch bookings", value: money(m.bookingRevenue), now: m.bookingRevenue, before: p.bookingRevenue, note: `${counts(m.bookings)} bookings · ${counts(m.bookingHours)} h` },
          { label: "New customers", value: counts(m.newCustomers), now: m.newCustomers, before: p.newCustomers, note: `${counts(m.itemsSold)} items sold · ${counts(m.cancelled)} cancelled` },
        ]
      : [];

  const trend = report?.trend ?? [];
  const scale = niceScale(Math.max(0, ...trend.map((bucket) => bucket.orders + bucket.bookings)));
  const ticks = Array.from({ length: Math.round(scale.top / scale.step) + 1 }, (_, index) => index * scale.step);
  const daily = report?.period.kind === "month";
  const bucketTitle = (label: string) => (daily && report ? `${label} ${MONTHS[(report.period as { month: number }).month - 1]?.slice(0, 3)}` : label);

  const selectClass = "h-9 rounded-lg border bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <section aria-labelledby="sales-report-title" className="space-y-4">
      {/* Filters: one row above the figures */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="sales-report-title" className="text-lg font-semibold">Sales report</h2>
          <p className="text-sm text-muted-foreground">
            {report ? `${report.period.label} · compared with ${report.previous.label}` : "Monthly or yearly figures"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Report period" className="flex rounded-lg border p-0.5">
            {(["month", "year"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={kind === option}
                onClick={() => setKind(option)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${kind === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {option === "month" ? "Monthly" : "Yearly"}
              </button>
            ))}
          </div>
          {kind === "month" && (
            <select aria-label="Month" className={selectClass} value={month} onChange={(event) => setMonth(Number(event.target.value))}>
              {MONTHS.slice(0, lastMonth).map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Year"
            className={selectClass}
            value={year}
            onChange={(event) => {
              const next = Number(event.target.value);
              setYear(next);
              if (next === today.year && month > today.month) setMonth(today.month);
            }}
          >
            {years.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
          <Button onClick={() => void download()} disabled={downloading || loading}>
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
            Download PDF
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />{error}
        </div>
      )}

      {/* Headline figures */}
      <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {!report
          ? [0, 1, 2, 3].map((item) => <div key={item} className="h-32 animate-pulse rounded-xl border bg-muted/50" />)
          : tiles.map((tile) => (
              <Card key={tile.label} className="gap-2 py-5 shadow-sm">
                <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">{tile.label}</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tracking-tight tabular-nums">{tile.value}</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5">
                    <Change now={tile.now} before={tile.before} />
                    <span className="text-xs text-muted-foreground">vs {report.previous.label}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{tile.note}</p>
                </CardContent>
              </Card>
            ))}
      </div>

      {report && (
        <div className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
          {/* Trend */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>{daily ? "Sales by day" : "Sales by month"}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">Paid orders and bookings by the date they were placed · MYR</p>
              </div>
              <div className="flex items-center gap-3">
                <ul className="flex items-center gap-3 text-xs text-muted-foreground" aria-label="Legend">
                  <li className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${SHOP}`} />Shop orders</li>
                  <li className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${PITCH}`} />Pitch bookings</li>
                </ul>
                <Button variant="ghost" size="sm" onClick={() => setAsTable((value) => !value)} aria-pressed={asTable}>
                  {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
                  {asTable ? "Chart" : "Table"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {asTable ? (
                <div className="max-h-80 overflow-auto" data-lenis-prevent>
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                      <tr><th className="py-2 font-medium">{daily ? "Day" : "Month"}</th><th className="py-2 text-right font-medium">Shop orders</th><th className="py-2 text-right font-medium">Pitch bookings</th><th className="py-2 text-right font-medium">Total</th><th className="py-2 text-right font-medium">Orders</th></tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {trend.map((bucket) => (
                        <tr key={bucket.label} className="border-t">
                          <td className="py-1.5">{bucketTitle(bucket.label)}</td>
                          <td className="py-1.5 text-right">{money(bucket.orders)}</td>
                          <td className="py-1.5 text-right">{money(bucket.bookings)}</td>
                          <td className="py-1.5 text-right font-medium">{money(bucket.orders + bucket.bookings)}</td>
                          <td className="py-1.5 text-right">{bucket.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto" data-lenis-prevent>
                  <div className={`relative pt-3 ${daily ? "min-w-[640px]" : "min-w-[420px]"}`}>
                    {/* Gridlines and axis */}
                    <div className="relative ml-14 h-56">
                      {ticks.map((value) => (
                        <div key={value} className="absolute inset-x-0 border-t border-border/60" style={{ bottom: `${(value / scale.top) * 100}%` }}>
                          <span className="absolute -left-14 -top-2 w-12 text-right text-[10px] text-muted-foreground tabular-nums">{short(value)}</span>
                        </div>
                      ))}
                      <div className="absolute inset-0 flex items-end" onMouseLeave={() => setHover(null)}>
                        {trend.map((bucket, index) => {
                          const total = bucket.orders + bucket.bookings;
                          const shopH = (bucket.orders / scale.top) * 100;
                          const pitchH = (bucket.bookings / scale.top) * 100;
                          return (
                            <div
                              key={bucket.label}
                              tabIndex={0}
                              aria-label={`${bucketTitle(bucket.label)}: ${money(total)} (shop ${money(bucket.orders)}, bookings ${money(bucket.bookings)})`}
                              onMouseEnter={() => setHover(index)}
                              onFocus={() => setHover(index)}
                              onBlur={() => setHover(null)}
                              className="relative flex h-full flex-1 flex-col items-center justify-end outline-none focus-visible:bg-muted/40"
                            >
                              {hover === index && <div aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" />}
                              <div className={`relative flex w-[62%] max-w-7 flex-col justify-end gap-[2px] ${hover !== null && hover !== index ? "opacity-60" : ""}`} style={{ height: "100%" }}>
                                {pitchH > 0 && <div className={`w-full ${shopH > 0 ? "" : "rounded-b-[2px]"} rounded-t-[4px] ${PITCH}`} style={{ height: `${pitchH}%` }} />}
                                {shopH > 0 && <div className={`w-full ${pitchH > 0 ? "" : "rounded-t-[4px]"} ${SHOP}`} style={{ height: `${shopH}%` }} />}
                              </div>
                              {hover === index && (
                                <div
                                  role="tooltip"
                                  className={`pointer-events-none absolute top-0 z-10 w-44 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg ${index >= trend.length / 2 ? "right-full mr-1" : "left-full ml-1"}`}
                                >
                                  <p className="font-semibold">{bucketTitle(bucket.label)}</p>
                                  <p className="mt-1 flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><span className={`size-2 rounded-sm ${SHOP}`} />Shop</span><span className="tabular-nums">{money(bucket.orders)}</span></p>
                                  <p className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><span className={`size-2 rounded-sm ${PITCH}`} />Bookings</span><span className="tabular-nums">{money(bucket.bookings)}</span></p>
                                  <p className="mt-1 flex justify-between border-t pt-1 font-medium"><span>Total</span><span className="tabular-nums">{money(total)}</span></p>
                                  <p className="text-muted-foreground">{bucket.count} paid order{bucket.count === 1 ? "" : "s"}</p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="ml-14 mt-2 flex text-[10px] text-muted-foreground">
                      {trend.map((bucket, index) => (
                        <span key={bucket.label} className="flex-1 text-center">
                          {!daily || index === 0 || (index + 1) % 5 === 0 || index === trend.length - 1 ? bucket.label : ""}
                        </span>
                      ))}
                    </div>
                    {trend.every((bucket) => !bucket.orders && !bucket.bookings) && (
                      <p className="pointer-events-none absolute inset-x-0 top-24 ml-14 text-center text-sm text-muted-foreground">No paid sales in {report.period.label}.</p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Best sellers + payments */}
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Best sellers</CardTitle><p className="text-sm text-muted-foreground">{report.period.label} · by sales</p></CardHeader>
              <CardContent>
                {report.topProducts.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">Nothing sold in this period.</p>
                ) : (
                  <ol className="space-y-2.5">
                    {report.topProducts.slice(0, 5).map((row, index) => (
                      <li key={row.name} className="flex items-center gap-3 text-sm">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">{index + 1}</span>
                        <span className="min-w-0 flex-1">
                          {row.productId ? <Link href={`/office/products/${row.productId}`} className="block truncate font-medium hover:underline">{row.name}</Link> : <span className="block truncate font-medium">{row.name}</span>}
                          <span className="text-xs text-muted-foreground">{counts(row.quantity)} sold</span>
                        </span>
                        <span className="font-medium tabular-nums">{money(row.revenue)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>How customers paid</CardTitle><p className="text-sm text-muted-foreground">Shop orders · {report.period.label}</p></CardHeader>
              <CardContent>
                {report.paymentMethods.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">No payments in this period.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {report.paymentMethods.map((row) => (
                      <li key={row.label} className="flex items-center justify-between gap-3">
                        <span>{row.label} <span className="text-xs text-muted-foreground">· {row.count}</span></span>
                        <span className="font-medium tabular-nums">{money(row.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {report.reviews.count > 0 && (
                  <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                    {report.reviews.count} product review{report.reviews.count === 1 ? "" : "s"} · average {report.reviews.average?.toFixed(1)} ★
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </section>
  );
}
