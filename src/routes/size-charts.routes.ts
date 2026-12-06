// ROUTE CARTA SAIZ: ukuran (cm) setiap saiz untuk jersi dan seluar.
import { Router } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { validate } from "../middleware/validate";
import { sizeCodeSchema } from "../schemas/product.schema";
import { SIZE_CODE, listSizes } from "../utils/sizes";

/**
 * Shop size charts (Shopee style) for jerseys and pants, shown on the product
 * page before adding to cart. One chart per category; the office edits the
 * values. Columns are fixed per category, values are in cm.
 */

export const SIZE_CHART_CATEGORIES = ["JERSEY", "PANTS"] as const;
type ChartCategory = (typeof SIZE_CHART_CATEGORIES)[number];

export const SIZE_CHART_COLUMNS: Record<ChartCategory, { key: string; label: string; letter: string; how: string }[]> = {
  JERSEY: [
    { key: "chest", label: "Chest", letter: "A", how: "Across the front from armpit to armpit, laid flat (all round = A × 2)." },
    { key: "length", label: "Length", letter: "B", how: "From the highest point of the shoulder down to the hem." },
    { key: "shoulder", label: "Shoulder", letter: "C", how: "From one shoulder seam to the other, across the back." },
    { key: "sleeve", label: "Sleeve", letter: "D", how: "From the shoulder seam to the end of the sleeve." },
  ],
  PANTS: [
    { key: "waist", label: "Waist", letter: "A", how: "All round the waistband, relaxed (it stretches a few cm more)." },
    { key: "hip", label: "Hip", letter: "B", how: "All round the widest part of the seat." },
    { key: "length", label: "Length", letter: "C", how: "From the top of the waistband down the side to the hem." },
    { key: "legOpening", label: "Leg opening", letter: "D", how: "Across the bottom of one leg, laid flat." },
  ],
};

type Rows = Record<string, Record<string, number | null>>;

const DEFAULT_ROWS: Record<ChartCategory, Rows> = {
  JERSEY: {
    XS: { chest: 47, length: 70, shoulder: 41, sleeve: 19 },
    S: { chest: 49, length: 72, shoulder: 43, sleeve: 20 },
    M: { chest: 51, length: 74, shoulder: 45, sleeve: 21 },
    L: { chest: 54, length: 76, shoulder: 47, sleeve: 22 },
    XL: { chest: 57, length: 78, shoulder: 49, sleeve: 23 },
    XXL: { chest: 60, length: 80, shoulder: 51, sleeve: 24 },
    // Kids (same as the custom jersey size guide).
    "4Y": { chest: 36, length: 50, shoulder: 30, sleeve: 13 },
    "6Y": { chest: 38, length: 54, shoulder: 32, sleeve: 14 },
    "8Y": { chest: 41, length: 58, shoulder: 34, sleeve: 15 },
    "10Y": { chest: 43, length: 62, shoulder: 36, sleeve: 16 },
    "12Y": { chest: 45, length: 65, shoulder: 38, sleeve: 17 },
    "14Y": { chest: 47, length: 68, shoulder: 40, sleeve: 18 },
  },
  PANTS: {
    XS: { waist: 64, hip: 92, length: 40, legOpening: 28 },
    S: { waist: 68, hip: 96, length: 42, legOpening: 29 },
    M: { waist: 72, hip: 100, length: 44, legOpening: 30 },
    L: { waist: 76, hip: 104, length: 46, legOpening: 31 },
    XL: { waist: 80, hip: 108, length: 48, legOpening: 32 },
    XXL: { waist: 84, hip: 112, length: 50, legOpening: 33 },
  },
};

const DEFAULT_NOTE: Record<ChartCategory, string> = {
  JERSEY: "Measured with the jersey laid flat. Measurements may vary by 1–2 cm.",
  PANTS: "Measured with the pants laid flat. Elastic waist stretches a few cm. Measurements may vary by 1–2 cm.",
};

// Bina carta saiz bagi satu kategori (guna nilai yang disimpan atau nilai lalai).
function chartFor(category: ChartCategory, sizes: string[], saved?: { rows: unknown; note: string | null; updatedAt: Date } | null) {
  const stored = (saved?.rows && typeof saved.rows === "object" ? saved.rows : {}) as Rows;
  const columns = SIZE_CHART_COLUMNS[category];
  const rows = sizes.map((size) => ({
    size,
    values: Object.fromEntries(columns.map((column) => [column.key, stored[size] ? stored[size][column.key] ?? null : DEFAULT_ROWS[category][size]?.[column.key] ?? null])),
  }));
  return {
    category,
    columns,
    rows,
    note: saved ? saved.note ?? "" : DEFAULT_NOTE[category],
    updatedAt: saved?.updatedAt ?? null,
  };
}

/**
 * A product's own chart, cleaned: only jersey / pants, only known sizes and
 * columns, values rounded to 0.1 cm. Null = no own chart (use the standard one).
 */
export function productSizeChart(category: string, chart: { rows: { size: string; values: Record<string, number | null> }[]; note: string } | null | undefined) {
  if (!chart || !SIZE_CHART_CATEGORIES.includes(category as ChartCategory)) return null;
  const keys = new Set(SIZE_CHART_COLUMNS[category as ChartCategory].map((column) => column.key));
  const rows: Rows = {};
  for (const row of chart.rows) {
    if (!SIZE_CODE.test(row.size) || row.size === "FREE") continue;
    rows[row.size] = Object.fromEntries(Object.entries(row.values).filter(([key]) => keys.has(key)).map(([key, value]) => [key, value === null ? null : Math.round(value * 10) / 10]));
  }
  return { rows, note: chart.note.trim() };
}

async function allCharts() {
  const [saved, sizes] = await Promise.all([prisma.sizeChart.findMany(), listSizes()]);
  return SIZE_CHART_CATEGORIES.map((category) => chartFor(category, sizes, saved.find((chart) => chart.category === category)));
}

export const sizeChartsRouter = Router();

// GET /api/size-charts — every shop size chart (jersey and pants).
// GET: carta saiz untuk pelanggan.
sizeChartsRouter.get("/", async (_req, res) => {
  try {
    return res.json({ success: true, data: await allCharts() });
  } catch (error) {
    console.error("Failed to load size charts:", error);
    return res.status(500).json({ success: false, message: "Unable to load the size charts" });
  }
});

const measurement = z.number().min(0).max(300).nullable();
const updateSchema = z
  .object({
    rows: z.array(z.object({ size: sizeCodeSchema, values: z.record(z.string().max(20), measurement) }).strict()).max(40),
    note: z.string().trim().max(500),
  })
  .strict();

export const adminSizeChartsRouter = Router();
adminSizeChartsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

adminSizeChartsRouter.get("/", async (_req, res) => {
  try {
    return res.json({ success: true, data: await allCharts() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load the size charts" });
  }
});

// PUT /api/admin/size-charts/:category — replace the values and note of one chart.
// PUT: Office kemas kini carta saiz satu kategori.
adminSizeChartsRouter.put("/:category", validate(updateSchema), async (req, res) => {
  const category = String(req.params.category).toUpperCase() as ChartCategory;
  if (!SIZE_CHART_CATEGORIES.includes(category)) return res.status(404).json({ success: false, message: "Size charts are only for jerseys and pants" });
  const body = req.body as z.infer<typeof updateSchema>;
  const keys = new Set(SIZE_CHART_COLUMNS[category].map((column) => column.key));
  const rows: Rows = {};
  for (const row of body.rows) {
    rows[row.size] = Object.fromEntries(Object.entries(row.values).filter(([key]) => keys.has(key)).map(([key, value]) => [key, value === null ? null : Math.round(value * 10) / 10]));
  }
  try {
    const saved = await prisma.sizeChart.upsert({
      where: { category },
      create: { category, rows, note: body.note || null },
      update: { rows, note: body.note || null },
    });
    return res.json({ success: true, data: chartFor(category, await listSizes(), saved), message: "Size chart saved" });
  } catch (error) {
    console.error("Failed to save size chart:", error);
    return res.status(500).json({ success: false, message: "Unable to save the size chart" });
  }
});
