// API OFFICE - LAPORAN JUALAN: data laporan dan muat turun PDF.
import { API_URL } from "@/lib/config";

/** Office dashboard sales reports (monthly / yearly) and their PDF. Full admins only. */

export type ReportPeriod = { kind: "month"; year: number; month: number } | { kind: "year"; year: number };

export type ReportMetrics = {
  revenue: number;
  orderRevenue: number;
  bookingRevenue: number;
  paidOrders: number;
  averageOrder: number;
  discounts: number;
  shippingFees: number;
  bookings: number;
  bookingHours: number;
  newCustomers: number;
  allOrders: number;
  cancelled: number;
};

export type SalesReport = {
  period: ReportPeriod & { label: string; start: string; end: string };
  previous: ReportPeriod & { label: string };
  metrics: ReportMetrics & { itemsSold: number };
  previousMetrics: ReportMetrics;
  /** Each day of the month, or each month of the year. */
  trend: { label: string; orders: number; bookings: number; count: number }[];
  topProducts: { name: string; productId: number | null; quantity: number; revenue: number }[];
  paymentMethods: { label: string; count: number; amount: number }[];
  statusCounts: { status: string; count: number }[];
  reviews: { count: number; average: number | null };
  lowStock: number;
  generatedAt: string;
  firstYear: number;
};

const query = (period: ReportPeriod) =>
  new URLSearchParams(
    period.kind === "month" ? { period: "month", year: String(period.year), month: String(period.month) } : { period: "year", year: String(period.year) }
  ).toString();

function adminToken() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Please sign in again.");
  return token;
}

// Dapatkan data laporan jualan bagi bulan/tahun yang dipilih.
export async function getSalesReport(period: ReportPeriod, signal?: AbortSignal): Promise<SalesReport> {
  const response = await fetch(`${API_URL}/api/admin/reports?${query(period)}`, { headers: { Authorization: `Bearer ${adminToken()}` }, cache: "no-store", signal });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to load the report");
  return result.data;
}

/** Download the report as a PDF; returns the file name. */
// Muat turun laporan jualan sebagai fail PDF.
export async function downloadSalesReport(period: ReportPeriod) {
  const response = await fetch(`${API_URL}/api/admin/reports/pdf?${query(period)}`, { headers: { Authorization: `Bearer ${adminToken()}` }, cache: "no-store" });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || "Unable to make the PDF.");
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "sales-report.pdf";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}
