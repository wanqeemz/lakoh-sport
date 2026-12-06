"use client";
// PANDUAN SAIZ jersi: jadual ukuran, cari saiz sendiri dan rajah cara mengukur.

import { useState } from "react";
import { Ruler, Sparkles } from "lucide-react";

import { SizeChartTable, UnitToggle, type SizeChartColumn, type SizeChartUnit } from "@/components/shop/size-chart-table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ADULT_JERSEY_SIZES,
  JERSEY_SIZE_CHART,
  JERSEY_SIZE_GROUPS,
  KIDS_JERSEY_SIZES,
  recommendJerseySize,
  type JerseySizeOption,
} from "@/lib/custom-jersey";
import { cn } from "@/lib/utils";

const COLUMNS: SizeChartColumn[] = [
  { key: "chest", label: "Chest", letter: "A" },
  { key: "length", label: "Length", letter: "B" },
  { key: "shoulder", label: "Shoulder", letter: "C" },
  { key: "sleeve", label: "Sleeve", letter: "D" },
];

const ROWS = JERSEY_SIZE_GROUPS.flatMap((group) =>
  group.sizes.map((size) => {
    const row = JERSEY_SIZE_CHART[size];
    return { size, values: { chest: row.width, length: row.length, shoulder: row.shoulder, sleeve: row.sleeve } };
  })
);

const GROUPS = [
  { label: "Kids · by age (4Y ≈ 4–5 years)", sizes: KIDS_JERSEY_SIZES },
  { label: "Adult", sizes: ADULT_JERSEY_SIZES },
];

const MEASURES = [
  { letter: "A", name: "Chest", text: "Across the front from armpit to armpit, jersey laid flat. All round = A × 2." },
  { letter: "B", name: "Length", text: "From the highest point of the shoulder straight down to the hem." },
  { letter: "C", name: "Shoulder", text: "From one shoulder seam to the other, across the back." },
  { letter: "D", name: "Sleeve", text: "From the shoulder seam to the end of the sleeve." },
];

/**
 * "Size guide" link for the custom jersey sizes: a dialog with the size chart
 * (the same one production prints from), how to measure and a "find my size"
 * helper. Sizes already picked for the team are marked with their count.
 */
// Komponen panduan saiz.
export function SizeGuide({ picked = [], className }: { picked?: readonly string[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<SizeChartUnit>("cm");
  const counts = new Map<string, number>();
  for (const size of picked) counts.set(size, (counts.get(size) ?? 0) + 1);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline", className)}
      >
        <Ruler className="size-3.5" /> Size guide
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg">Custom jersey size guide</DialogTitle>
            <DialogDescription>Measurements of the finished jersey laid flat. Compare with a jersey that fits you well, or use Find my size.</DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Size chart ({unit === "cm" ? "cm" : "inches"})</p>
            <UnitToggle unit={unit} onChange={setUnit} />
          </div>
          <SizeChartTable columns={COLUMNS} rows={ROWS} unit={unit} highlight={counts} groups={GROUPS} />

          <section className="grid gap-4 rounded-xl border bg-muted/30 p-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
            <MeasureDiagram />
            <div>
              <p className="mb-2 text-sm font-semibold">How to measure</p>
              <dl className="space-y-1.5 text-xs text-muted-foreground">
                {MEASURES.map((item) => (
                  <div key={item.letter} className="flex gap-2">
                    <dt className="flex size-4 shrink-0 items-center justify-center rounded bg-brand/20 text-[10px] font-bold text-foreground">{item.letter}</dt>
                    <dd>
                      <span className="font-semibold text-foreground">{item.name}:</span> {item.text}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <FindMySize />

          <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
            <li>Measurements may vary by 1–2 cm.</li>
            <li>Between two sizes? Choose the bigger one for a relaxed fit, the smaller one for a tight fit.</li>
            <li>Names, numbers and logos keep their size on bigger jerseys and are scaled down a little on smaller ones.</li>
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Body chest (all round) → the recommended size, kids or adult. */
// Cadangkan saiz berdasarkan ukuran dada.
function FindMySize() {
  const [group, setGroup] = useState<"adult" | "kids">("adult");
  const [chest, setChest] = useState("");
  const value = Number(chest);
  const valid = chest.trim() !== "" && Number.isFinite(value) && value >= 40 && value <= 160;
  const size: JerseySizeOption | null = valid ? recommendJerseySize(value, group) : null;

  return (
    <section className="rounded-xl border border-brand-strong/40 bg-brand/[.06] p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-brand-strong" /> Find my size
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Measure around the fullest part of the chest, under the armpits, with the tape level.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div role="group" aria-label="Who is it for" className="inline-flex h-9 rounded-lg border bg-background p-0.5 text-sm">
          {(["adult", "kids"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={group === option}
              onClick={() => setGroup(option)}
              className={cn("rounded-md px-3 font-medium", group === option ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {option === "adult" ? "Adult" : "Kids"}
            </button>
          ))}
        </div>
        <label className="flex h-9 items-center gap-2 rounded-lg border bg-background px-2.5 text-sm">
          <span className="text-muted-foreground">Chest</span>
          <input
            inputMode="decimal"
            value={chest}
            onChange={(event) => /^\d{0,3}(\.\d?)?$/.test(event.target.value) && setChest(event.target.value)}
            placeholder={group === "adult" ? "92" : "64"}
            aria-label="Body chest measurement in cm"
            className="w-14 bg-transparent text-right outline-none"
          />
          <span className="text-muted-foreground">cm</span>
        </label>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm">
        {!chest.trim() ? null : !valid ? (
          <span className="text-muted-foreground">Enter a chest measurement between 40 and 160 cm.</span>
        ) : size ? (
          <>
            We recommend <span className="rounded-md bg-brand px-1.5 py-0.5 font-bold text-brand-foreground">{size}</span>
            <span className="text-muted-foreground"> · jersey chest {JERSEY_SIZE_CHART[size].width * 2} cm all round</span>
          </>
        ) : group === "kids" ? (
          <span className="text-muted-foreground">Bigger than the kids&apos; sizes: try the Adult sizes.</span>
        ) : (
          <span className="text-muted-foreground">Bigger than XXL: chat with us and we&apos;ll help with a special size.</span>
        )}
      </p>
    </section>
  );
}

/** A flat jersey outline with the A–D measurements. */
function MeasureDiagram() {
  const arrow = { className: "stroke-brand-strong", strokeWidth: 2.5, markerStart: "url(#size-guide-arrow)", markerEnd: "url(#size-guide-arrow)" };
  const label = "fill-current text-[10px] font-bold";
  return (
    <svg
      viewBox="0 0 140 150"
      role="img"
      aria-label="How to measure: A chest from armpit to armpit, B length from shoulder to hem, C shoulder to shoulder, D sleeve"
      className="mx-auto w-32 text-foreground sm:w-full"
    >
      <defs>
        <marker id="size-guide-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" className="fill-brand-strong" />
        </marker>
      </defs>
      <path d="M48 14 Q70 26 92 14 L120 26 L134 58 L114 66 L108 54 L108 142 L32 142 L32 54 L26 66 L6 58 L20 26 Z" className="fill-muted stroke-current" strokeWidth="2" strokeLinejoin="round" />
      <line x1="22" y1="22" x2="118" y2="22" {...arrow} />
      <text x="70" y="10" textAnchor="middle" className={label}>C</text>
      <line x1="34" y1="62" x2="106" y2="62" {...arrow} />
      <text x="62" y="57" textAnchor="middle" className={label}>A</text>
      <line x1="94" y1="20" x2="94" y2="139" {...arrow} />
      <text x="86" y="104" textAnchor="middle" className={label}>B</text>
      <line x1="122" y1="29" x2="131" y2="54" {...arrow} />
      <text x="134" y="38" textAnchor="middle" className={label}>D</text>
    </svg>
  );
}
