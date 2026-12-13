"use client";
// Jadual carta saiz (cm / inci).

import { cn } from "@/lib/utils";

export type SizeChartUnit = "cm" | "in";
export type SizeChartColumn = { key: string; label: string; letter?: string };
export type SizeChartRow = { size: string; values: Record<string, number | null | undefined> };

const toUnit = (cm: number, unit: SizeChartUnit) => (unit === "cm" ? String(Math.round(cm * 10) / 10) : (cm / 2.54).toFixed(1));

/** cm / inch switch for size charts. */
export function UnitToggle({ unit, onChange }: { unit: SizeChartUnit; onChange: (unit: SizeChartUnit) => void }) {
  return (
    <div role="group" aria-label="Units" className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs font-semibold">
      {(["cm", "in"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={unit === option}
          onClick={() => onChange(option)}
          className={cn("rounded-md px-2.5 py-1 transition-colors", unit === option ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {option === "cm" ? "cm" : "inch"}
        </button>
      ))}
    </div>
  );
}

/**
 * A size chart table (sizes down, measurements across), shared by the custom
 * jersey Size Guide and the shop Size Chart. Values are stored in cm. Scrolls
 * sideways on narrow screens; the size column stays put.
 */
export function SizeChartTable({
  columns,
  rows,
  unit,
  highlight,
  groups,
}: {
  columns: SizeChartColumn[];
  rows: SizeChartRow[];
  unit: SizeChartUnit;
  /** Sizes to mark, with a count badge when above 0. */
  highlight?: Map<string, number>;
  /** Optional group headings: label shown before the first row of each group. */
  groups?: { label: string; sizes: readonly string[] }[];
}) {
  const visible = columns.filter((column) => rows.some((row) => row.values[column.key] != null));
  const headingBefore = new Map<string, string>();
  for (const group of groups ?? []) {
    const first = rows.find((row) => group.sizes.includes(row.size));
    if (first) headingBefore.set(first.size, group.label);
  }

  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="sticky left-0 z-10 border-b bg-popover py-2 pr-2 text-left text-[11px] font-medium sm:pr-3 sm:text-xs">Size</th>
            {visible.map((column) => (
              <th key={column.key} className="border-b px-1.5 py-2 text-right text-[11px] font-medium sm:px-2 sm:text-xs">
                {column.letter && <span className="mr-1 hidden size-4 items-center justify-center rounded bg-brand/20 text-[10px] font-bold text-foreground sm:inline-flex">{column.letter}</span>}
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.flatMap((row) => {
            const count = highlight?.get(row.size);
            const marked = count !== undefined;
            const cells = [];
            const heading = headingBefore.get(row.size);
            if (heading) {
              cells.push(
                <tr key={`group-${row.size}`}>
                  <th colSpan={visible.length + 1} className="sticky left-0 bg-popover pb-1 pt-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {heading}
                  </th>
                </tr>
              );
            }
            cells.push(
              <tr key={row.size} className={cn(marked && "bg-brand/10")}>
                <td className={cn("sticky left-0 z-10 border-b py-2 pl-1 pr-2 font-semibold sm:pr-3", marked ? "bg-[color-mix(in_oklab,var(--color-popover),var(--color-brand)_10%)]" : "bg-popover")}>
                  {row.size}
                  {count ? <span className="ml-1.5 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-brand-foreground">×{count}</span> : null}
                </td>
                {visible.map((column) => {
                  const value = row.values[column.key];
                  return (
                    <td key={column.key} className="border-b px-1.5 py-2 text-right tabular-nums sm:px-2">
                      {value == null ? "–" : toUnit(value, unit)}
                    </td>
                  );
                })}
              </tr>
            );
            return cells;
          })}
        </tbody>
      </table>
    </div>
  );
}
