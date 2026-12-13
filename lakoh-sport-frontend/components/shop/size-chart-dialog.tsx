"use client";
// DIALOG CARTA SAIZ dengan rajah cara mengukur jersi/seluar.

import { useEffect, useState } from "react";
import { Loader2, Ruler } from "lucide-react";

import { SizeChartTable, UnitToggle, type SizeChartUnit } from "@/components/shop/size-chart-table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getSizeCharts, type SizeChart, type SizeChartCategory } from "@/lib/api/size-charts";
import type { ProductSizeChart } from "@/lib/types/product";
import { cn } from "@/lib/utils";

const TITLES: Record<SizeChartCategory, string> = { JERSEY: "Jersey size chart", PANTS: "Pants size chart" };

/**
 * "Size chart" link on shop products (jerseys and pants), Shopee style: a
 * dialog with the measurements per size, how to measure and a cm / inch switch.
 */
// Butang yang membuka carta saiz.
export function SizeChartButton({
  category,
  productChart,
  selectedSize,
  sizes,
  className,
}: {
  category: SizeChartCategory;
  /** The product's own chart; without it the standard chart for the category is shown. */
  productChart?: ProductSizeChart | null;
  selectedSize?: string | null;
  /** This product's sizes: the chart shows only these rows. */
  sizes?: string[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<SizeChartUnit>("cm");
  const [chart, setChart] = useState<SizeChart | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || chart) return;
    let active = true;
    getSizeCharts()
      .then((charts) => {
        if (!active) return;
        const standard = charts.find((item) => item.category === category) ?? null;
        // Same columns as the standard chart, this product's own values and note.
        const offered = sizes?.length ? new Set(sizes) : null;
        const only = <T extends { rows: { size: string }[] }>(value: T): T => (offered ? { ...value, rows: value.rows.filter((row) => offered.has(row.size)) } : value);
        setChart(
          standard && productChart
            ? {
                ...standard,
                rows: standard.rows.filter((row) => productChart.rows[row.size]).map((row) => ({ size: row.size, values: Object.fromEntries(standard.columns.map((column) => [column.key, productChart.rows[row.size]?.[column.key] ?? null])) })),
                note: productChart.note,
              }
            : standard && only(standard)
        );
      })
      .catch((err) => active && setError(err instanceof Error ? err.message : "Unable to load the size chart"));
    return () => {
      active = false;
    };
  }, [open, chart, category, productChart, sizes]);

  const highlight = selectedSize ? new Map([[selectedSize, 0]]) : undefined;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
        className={cn("inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline", className)}
      >
        <Ruler className="size-4" /> Size chart
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg">{TITLES[category]}</DialogTitle>
            <DialogDescription>Compare with a {category === "PANTS" ? "pair of pants" : "jersey"} that fits you well before choosing your size.</DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          ) : !chart ? (
            <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading the size chart…
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Measurements ({unit === "cm" ? "cm" : "inches"})</p>
                <UnitToggle unit={unit} onChange={setUnit} />
              </div>
              <SizeChartTable columns={chart.columns} rows={chart.rows} unit={unit} highlight={highlight} />
              <section className="grid gap-4 rounded-xl border bg-muted/30 p-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center">
                {category === "PANTS" ? <PantsDiagram /> : <JerseyDiagram />}
                <div>
                  <p className="mb-2 text-sm font-semibold">How to measure</p>
                  <dl className="space-y-1.5 text-xs text-muted-foreground">
                    {chart.columns.map((column) => (
                      <div key={column.key} className="flex gap-2">
                        <dt className="flex size-4 shrink-0 items-center justify-center rounded bg-brand/20 text-[10px] font-bold text-foreground">{column.letter}</dt>
                        <dd>
                          <span className="font-semibold text-foreground">{column.label}:</span> {column.how}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>
              {chart.note && <p className="text-xs text-muted-foreground">{chart.note}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const ARROW = { className: "stroke-brand-strong", strokeWidth: 2.5, markerStart: "url(#size-chart-arrow)", markerEnd: "url(#size-chart-arrow)" };
const LABEL = "fill-current text-[10px] font-bold";
const Marker = () => (
  <defs>
    <marker id="size-chart-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 Z" className="fill-brand-strong" />
    </marker>
  </defs>
);

// Rajah ukuran jersi.
function JerseyDiagram() {
  return (
    <svg viewBox="0 0 140 150" role="img" aria-label="Jersey measurements A to D" className="mx-auto w-28 text-foreground sm:w-full">
      <Marker />
      <path d="M48 14 Q70 26 92 14 L120 26 L134 58 L114 66 L108 54 L108 142 L32 142 L32 54 L26 66 L6 58 L20 26 Z" className="fill-muted stroke-current" strokeWidth="2" strokeLinejoin="round" />
      <line x1="22" y1="22" x2="118" y2="22" {...ARROW} />
      <text x="70" y="10" textAnchor="middle" className={LABEL}>C</text>
      <line x1="34" y1="62" x2="106" y2="62" {...ARROW} />
      <text x="62" y="57" textAnchor="middle" className={LABEL}>A</text>
      <line x1="94" y1="20" x2="94" y2="139" {...ARROW} />
      <text x="86" y="104" textAnchor="middle" className={LABEL}>B</text>
      <line x1="122" y1="29" x2="131" y2="54" {...ARROW} />
      <text x="134" y="38" textAnchor="middle" className={LABEL}>D</text>
    </svg>
  );
}

// Rajah ukuran seluar.
function PantsDiagram() {
  return (
    <svg viewBox="0 0 140 150" role="img" aria-label="Pants measurements A to D" className="mx-auto w-28 text-foreground sm:w-full">
      <Marker />
      <path d="M30 20 L110 20 L122 128 L76 128 L70 70 L64 128 L18 128 Z" className="fill-muted stroke-current" strokeWidth="2" strokeLinejoin="round" />
      <line x1="30" y1="14" x2="110" y2="14" {...ARROW} />
      <text x="70" y="9" textAnchor="middle" className={LABEL}>A</text>
      <line x1="26" y1="50" x2="114" y2="50" {...ARROW} />
      <text x="48" y="45" textAnchor="middle" className={LABEL}>B</text>
      <line x1="10" y1="22" x2="10" y2="126" {...ARROW} />
      <text x="4" y="78" textAnchor="middle" className={LABEL}>C</text>
      <line x1="78" y1="137" x2="120" y2="137" {...ARROW} />
      <text x="99" y="148" textAnchor="middle" className={LABEL}>D</text>
    </svg>
  );
}
