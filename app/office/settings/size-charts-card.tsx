"use client";
// KAD CARTA SAIZ standard bagi jersi dan seluar.

import { useEffect, useState } from "react";
import { Loader2, Ruler, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminSizeCharts, saveSizeChart, type SizeChart, type SizeChartCategory } from "@/lib/api/size-charts";
import { cn } from "@/lib/utils";

const TABS: { category: SizeChartCategory; label: string }[] = [
  { category: "JERSEY", label: "Jersey" },
  { category: "PANTS", label: "Pants" },
];

// Editable copy: values as text so a box can be empty while typing.
type Draft = { rows: { size: string; values: Record<string, string> }[]; note: string };
const toDraft = (chart: SizeChart): Draft => ({
  rows: chart.rows.map((row) => ({ size: row.size, values: Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, value == null ? "" : String(value)])) })),
  note: chart.note,
});

/** Office > Settings: the shop size charts customers see on jersey and pants products. */
export function SizeChartsCard() {
  const [charts, setCharts] = useState<SizeChart[] | null>(null);
  const [tab, setTab] = useState<SizeChartCategory>("JERSEY");
  const [drafts, setDrafts] = useState<Partial<Record<SizeChartCategory, Draft>>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    getAdminSizeCharts()
      .then((loaded) => {
        setCharts(loaded);
        setDrafts(Object.fromEntries(loaded.map((chart) => [chart.category, toDraft(chart)])));
      })
      .catch((error) => setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to load the size charts" }));
  }, []);

  const chart = charts?.find((item) => item.category === tab);
  const draft = drafts[tab];
  const invalid = draft?.rows.some((row) => Object.values(row.values).some((value) => value.trim() !== "" && !(Number(value) >= 0 && Number(value) <= 300)));

  function setValue(size: string, key: string, value: string) {
    if (!/^\d{0,3}(\.\d?)?$/.test(value)) return;
    setDrafts((current) => {
      const target = current[tab];
      if (!target) return current;
      return { ...current, [tab]: { ...target, rows: target.rows.map((row) => (row.size === size ? { ...row, values: { ...row.values, [key]: value } } : row)) } };
    });
    setMessage(null);
  }

  // Simpan carta saiz.
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || invalid) return;
    setSaving(true);
    setMessage(null);
    try {
      const saved = await saveSizeChart(tab, {
        rows: draft.rows.map((row) => ({ size: row.size, values: Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, value.trim() === "" ? null : Number(value)])) })),
        note: draft.note,
      });
      setCharts((current) => current?.map((item) => (item.category === tab ? saved : item)) ?? current);
      setDrafts((current) => ({ ...current, [tab]: toDraft(saved) }));
      setMessage({ ok: true, text: `${tab === "JERSEY" ? "Jersey" : "Pants"} size chart saved.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to save the size chart" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ruler className="size-5" /> Standard size charts
        </CardTitle>
        <p className="text-sm text-muted-foreground">The starting chart for jersey and pants products (cm). Each product can change its own chart in Products › Edit to match its cut; products without their own chart show this one.</p>
      </CardHeader>
      <CardContent>
        {!charts || !chart || !draft ? (
          message ? (
            <p className="text-sm text-destructive">{message.text}</p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </p>
          )
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div role="tablist" className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm font-medium">
              {TABS.map((item) => (
                <button
                  key={item.category}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.category}
                  onClick={() => {
                    setTab(item.category);
                    setMessage(null);
                  }}
                  className={cn("rounded-md px-3 py-1.5", tab === item.category ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1.5 pr-3 font-medium">Size</th>
                    {chart.columns.map((column) => (
                      <th key={column.key} className="px-1 py-1.5 font-medium" title={column.how}>
                        {column.letter} · {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draft.rows.map((row) => (
                    <tr key={row.size}>
                      <td className="py-1 pr-3 font-semibold">{row.size}</td>
                      {chart.columns.map((column) => (
                        <td key={column.key} className="px-1 py-1">
                          <input
                            inputMode="decimal"
                            aria-label={`${row.size} ${column.label} (cm)`}
                            value={row.values[column.key] ?? ""}
                            onChange={(event) => setValue(row.size, column.key, event.target.value)}
                            className="h-8 w-20 rounded-md border bg-background px-2 text-right tabular-nums"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Note under the chart</span>
              <textarea
                rows={2}
                maxLength={500}
                value={draft.note}
                onChange={(event) => {
                  setDrafts((current) => ({ ...current, [tab]: { ...draft, note: event.target.value } }));
                  setMessage(null);
                }}
                className="w-full rounded-md border bg-background px-3 py-2"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={saving || invalid}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save {tab === "JERSEY" ? "jersey" : "pants"} chart
              </Button>
              {message && <p className={cn("text-sm", message.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive")}>{message.text}</p>}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
