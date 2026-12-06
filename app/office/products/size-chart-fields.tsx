"use client";
// MEDAN CARTA SAIZ produk (ukuran cm setiap saiz).

import { useEffect, useRef, useState } from "react";
import { compareSizes } from "@/lib/api/products";
import { Loader2, RotateCcw, Ruler } from "lucide-react";

import { getSizeCharts, hasSizeChart, type SizeChart, type SizeChartCategory } from "@/lib/api/size-charts";
import type { ProductSizeChart } from "@/lib/types/product";
import { cn } from "@/lib/utils";

/** The sizes ticked for the product that get a chart row (adult then kids; not free size). */
const chartSizes = (sizes: readonly string[]) => [...new Set(sizes)].filter((size) => size !== "FREE").sort(compareSizes);

/** Editable copy of a product's chart: values as text so a box can be empty while typing. */
export type SizeChartDraft = { rows: Record<string, Record<string, string>>; note: string };

const fromStandard = (chart: SizeChart): SizeChartDraft => ({
  rows: Object.fromEntries(chart.rows.map((row) => [row.size, Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, value == null ? "" : String(value)]))])),
  note: chart.note,
});
const fromProduct = (chart: ProductSizeChart): SizeChartDraft => ({
  rows: Object.fromEntries(Object.entries(chart.rows).map(([size, values]) => [size, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value == null ? "" : String(value)]))])),
  note: chart.note,
});

/** The draft as the API takes it (only the sizes this product comes in). */
// Sediakan data carta saiz untuk dihantar ke backend.
export function sizeChartPayload(draft: SizeChartDraft | null, sizes: readonly string[]) {
  if (!draft) return null;
  return {
    rows: chartSizes(sizes).map((size) => ({
      size,
      values: Object.fromEntries(Object.entries(draft.rows[size] ?? {}).map(([key, value]) => [key, value.trim() === "" ? null : Number(value)])),
    })),
    note: draft.note,
  };
}

/**
 * Office › Add / Edit product: this product's own size chart (jersey and pants).
 * It starts from the standard chart in Settings; change it to match the cut.
 */
// Komponen medan carta saiz.
export function SizeChartFields({
  category,
  sizes,
  initial,
  draft,
  onChange,
}: {
  category: string;
  /** Sizes ticked for this product (rows shown). */
  sizes: readonly string[];
  initial: ProductSizeChart | null | undefined;
  draft: SizeChartDraft | null;
  onChange: (draft: SizeChartDraft | null) => void;
}) {
  const [standard, setStandard] = useState<SizeChart[] | null>(null);
  const [error, setError] = useState("");
  const chartCategory = hasSizeChart(category) ? (category as SizeChartCategory) : null;
  const columns = standard?.find((chart) => chart.category === chartCategory)?.columns ?? [];
  const rows = chartSizes(sizes);

  useEffect(() => {
    getSizeCharts()
      .then(setStandard)
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load the standard size charts"));
  }, []);

  // First load: the product's own chart, else the standard one for its category.
  // A different category: start again from that category's standard chart.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!standard || !chartCategory || loadedFor.current === chartCategory) return;
    const base = standard.find((chart) => chart.category === chartCategory);
    const first = loadedFor.current === null;
    loadedFor.current = chartCategory;
    onChange(first && initial ? fromProduct(initial) : base ? fromStandard(base) : null);
  }, [standard, chartCategory, initial, onChange]);

  if (!chartCategory) return null;

  function setValue(size: string, key: string, value: string) {
    if (!draft || !/^\d{0,3}(\.\d?)?$/.test(value)) return;
    onChange({ ...draft, rows: { ...draft.rows, [size]: { ...draft.rows[size], [key]: value } } });
  }

  function resetToStandard() {
    const base = standard?.find((chart) => chart.category === chartCategory);
    if (base) onChange(fromStandard(base));
  }

  return (
    <div className="min-w-0 space-y-3 rounded-lg border p-4 md:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Ruler className="size-4" /> Size chart for this product <span className="font-normal text-muted-foreground">(cm)</span>
          </p>
          <p className="text-xs text-muted-foreground">
            Customers see it as &quot;Size chart&quot; before adding to cart. It starts from the standard {chartCategory === "PANTS" ? "pants" : "jersey"} chart in Settings: change it to match this product&apos;s cut. Leave a box empty to show &quot;–&quot;.
          </p>
        </div>
        <button type="button" onClick={resetToStandard} disabled={!standard} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50">
          <RotateCcw className="size-3.5" /> Use the standard chart
        </button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !draft || !standard ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tick at least one size from XS to XXL above to fill in its measurements.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Size</th>
                  {columns.map((column) => (
                    <th key={column.key} className="px-1 py-1.5 font-medium" title={column.how}>
                      {column.letter} · {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((size) => (
                  <tr key={size}>
                    <td className="py-1 pr-3 font-semibold">{size}</td>
                    {columns.map((column) => (
                      <td key={column.key} className="px-1 py-1">
                        <input
                          inputMode="decimal"
                          aria-label={`${size} ${column.label} (cm)`}
                          value={draft.rows[size]?.[column.key] ?? ""}
                          onChange={(event) => setValue(size, column.key, event.target.value)}
                          className={cn("h-8 w-20 rounded-md border bg-background px-2 text-right tabular-nums")}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="block space-y-1 text-sm">
            <span className="text-xs font-medium">Note under the chart</span>
            <textarea
              rows={2}
              maxLength={500}
              value={draft.note}
              onChange={(event) => onChange({ ...draft, note: event.target.value })}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </label>
        </>
      )}
    </div>
  );
}
