// ROUTE ADMIN - LAPORAN JUALAN (/api/admin/reports): data laporan dan muat turun PDF.
import { Router } from "express";
import { z } from "zod";

import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { buildSalesReport, firstReportYear, salesReportPdf, type ReportPeriod } from "../services/sales-report";

/**
 * Sales reports (office dashboard; full admins only):
 *   GET /api/admin/reports?period=month&year=2026&month=11   the month's figures
 *   GET /api/admin/reports?period=year&year=2026              the year's figures
 *   GET /api/admin/reports/pdf?…same…                        the same report as a PDF download
 */
export const adminReportsRouter = Router();
adminReportsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));

const querySchema = z.discriminatedUnion("period", [
  z.object({ period: z.literal("month"), year: z.coerce.number().int().min(2020).max(2100), month: z.coerce.number().int().min(1).max(12) }),
  z.object({ period: z.literal("year"), year: z.coerce.number().int().min(2020).max(2100) }),
]);

// Baca tempoh (bulan/tahun) dari query URL.
function periodOf(query: unknown): ReportPeriod | null {
  const parsed = querySchema.safeParse(query);
  if (!parsed.success) return null;
  const value = parsed.data;
  return value.period === "month" ? { kind: "month", year: value.year, month: value.month } : { kind: "year", year: value.year };
}

// GET: data laporan jualan untuk dipaparkan di Office.
adminReportsRouter.get("/", async (req, res) => {
  const period = periodOf(req.query);
  if (!period) return res.status(400).json({ success: false, message: "Choose a month or a year" });
  try {
    const [report, firstYear] = await Promise.all([buildSalesReport(period), firstReportYear()]);
    return res.json({ success: true, data: { ...report, firstYear } });
  } catch (error) {
    console.error("Sales report failed:", error);
    return res.status(500).json({ success: false, message: "Unable to build the report. Please try again." });
  }
});

// GET /pdf: muat turun laporan jualan dalam bentuk PDF.
adminReportsRouter.get("/pdf", async (req, res) => {
  const period = periodOf(req.query);
  if (!period) return res.status(400).json({ success: false, message: "Choose a month or a year" });
  try {
    const report = await buildSalesReport(period);
    const pdf = await salesReportPdf(report);
    const name = period.kind === "month" ? `${period.year}-${String(period.month).padStart(2, "0")}` : String(period.year);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="lakoh-sport-sales-report-${name}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(pdf);
  } catch (error) {
    console.error("Sales report PDF failed:", error);
    return res.status(500).json({ success: false, message: "Unable to make the PDF. Please try again." });
  }
});
