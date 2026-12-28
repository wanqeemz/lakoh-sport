// LAPORAN JUALAN bulanan/tahunan untuk dashboard Office dan muat turun PDF.
// Mengira pesanan dan tempahan padang yang sudah dibayar, dibandingkan dengan tempoh sebelumnya.
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

import prisma from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";
import { getCompanySettings } from "./invoice";
import { LOW_STOCK_LIMIT } from "./scheduler";

/**
 * Sales reports for the office dashboard (monthly or yearly), as data for the
 * dashboard and as a PDF to download.
 *
 * Money counts paid orders and paid pitch bookings by the date they were placed
 * (Malaysia time), the same way the dashboard always has. Each figure comes with
 * the previous period's value for comparison.
 */

export type ReportPeriod = { kind: "month"; year: number; month: number } | { kind: "year"; year: number };

// MYT_OFFSET: waktu Malaysia ialah UTC + 8 jam. Laporan dikira ikut hari/bulan Malaysia, bukan UTC.
const MYT_OFFSET = 8 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Start of a Malaysia-time calendar day/month/year as a UTC instant. */
// mytStart: saat bermula satu hari/bulan/tahun dalam waktu Malaysia, sebagai masa UTC untuk carian pangkalan data.
const mytStart = (year: number, month = 0, day = 1) => new Date(Date.UTC(year, month, day) - MYT_OFFSET);

// Julat masa (mula dan tamat) bagi bulan/tahun yang dipilih.
// FUNGSI: range - tarikh mula dan tamat bagi tempoh laporan (satu bulan atau satu tahun).
function range(period: ReportPeriod) {
  if (period.kind === "month") {
    return { start: mytStart(period.year, period.month - 1), end: mytStart(period.year, period.month) };
  }
  return { start: mytStart(period.year), end: mytStart(period.year + 1) };
}

// Tempoh sebelumnya untuk perbandingan (bulan lepas / tahun lepas).
// FUNGSI: previousPeriod - tempoh sebelumnya untuk perbandingan (bulan lepas, atau tahun lepas).
export function previousPeriod(period: ReportPeriod): ReportPeriod {
  if (period.kind === "year") return { kind: "year", year: period.year - 1 };
  return period.month === 1 ? { kind: "month", year: period.year - 1, month: 12 } : { kind: "month", year: period.year, month: period.month - 1 };
}

// periodLabel: nama tempoh untuk paparan, contoh "December 2026" atau "2026".
export const periodLabel = (period: ReportPeriod) => (period.kind === "month" ? `${MONTHS_LONG[period.month - 1]} ${period.year}` : String(period.year));

/** Malaysia-time parts of an instant. */
// FUNGSI: myt - tukar masa UTC kepada tarikh Malaysia (tahun, bulan, hari) untuk mengumpul jualan ikut hari/bulan.
function myt(date: Date) {
  const local = new Date(date.getTime() + MYT_OFFSET);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth(), day: local.getUTCDate() };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** What counts as income: paid and not cancelled (a cancelled paid order or booking is owed a refund). */
// Yang dikira sebagai jualan: sudah DIBAYAR dan TIDAK dibatalkan. Pesanan/tempahan yang dibayar tetapi batal
// (atau tempahan yang tamat tempoh) perlu dipulangkan wangnya, jadi ia bukan hasil jualan.
export const SOLD_ORDER = { paymentStatus: "PAID", status: { not: "CANCELLED" } } satisfies Prisma.OrderWhereInput;
export const SOLD_BOOKING = { paymentStatus: "PAID", status: { notIn: ["CANCELLED", "EXPIRED"] } } satisfies Prisma.FacilityBookingWhereInput;

// Kira jumlah jualan, bilangan pesanan dan tempahan dalam tempoh itu.
/**
 * FUNGSI: totals
 * APA: Jumlah utama bagi satu tempoh: hasil jualan (pesanan dan tempahan padang DIBAYAR), bilangan pesanan
 *   dibayar, tempahan, pelanggan baru, pesanan dibuat dan dibatalkan, serta jumlah diskaun.
 *   Semua dikira ikut tarikh dibuat (waktu Malaysia).
 */
async function totals(period: ReportPeriod) {
  const { start, end } = range(period);
  const placed = { gte: start, lt: end };
  const [orders, bookings, newCustomers, allOrders, cancelled] = await Promise.all([
    prisma.order.findMany({
      where: { ...SOLD_ORDER, createdAt: placed },
      select: { id: true, total: true, discount: true, shippingFee: true, createdAt: true },
    }),
    prisma.facilityBooking.findMany({
      where: { ...SOLD_BOOKING, createdAt: placed },
      select: { total: true, createdAt: true, startsAt: true, endsAt: true },
    }),
    prisma.customer.count({ where: { createdAt: placed } }),
    prisma.order.count({ where: { createdAt: placed } }),
    prisma.order.count({ where: { createdAt: placed, status: "CANCELLED" } }),
  ]);
  const orderRevenue = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const bookingRevenue = bookings.reduce((sum, booking) => sum + Number(booking.total), 0);
  const bookingHours = bookings.reduce((sum, booking) => sum + (booking.endsAt.getTime() - booking.startsAt.getTime()) / 3_600_000, 0);
  return {
    orders,
    bookings,
    metrics: {
      revenue: round2(orderRevenue + bookingRevenue),
      orderRevenue: round2(orderRevenue),
      bookingRevenue: round2(bookingRevenue),
      paidOrders: orders.length,
      averageOrder: orders.length ? round2(orderRevenue / orders.length) : 0,
      discounts: round2(orders.reduce((sum, order) => sum + Number(order.discount), 0)),
      shippingFees: round2(orders.reduce((sum, order) => sum + Number(order.shippingFee), 0)),
      bookings: bookings.length,
      bookingHours: round2(bookingHours),
      newCustomers,
      allOrders,
      cancelled,
    },
  };
}

export type SalesReport = Awaited<ReturnType<typeof buildSalesReport>>;

// Bina laporan penuh: angka utama, trend jualan, produk terlaris, kaedah bayaran, status pesanan.
/**
 * FUNGSI: buildSalesReport
 * APA: Bina laporan jualan lengkap untuk satu tempoh:
 *   - metrics dan previousMetrics: jumlah utama tempoh ini berbanding tempoh sebelumnya;
 *   - trend: jualan ikut hari/bulan (untuk graf);
 *   - topProducts: produk terlaris; paymentMethods: jualan ikut kaedah bayaran;
 *   - statusCounts: bilangan pesanan ikut status; reviews: ringkasan ulasan; lowStock: stok rendah.
 * OUTPUT: data laporan, dipaparkan di dashboard dan digunakan untuk PDF.
 */
export async function buildSalesReport(period: ReportPeriod) {
  const previous = previousPeriod(period);
  const { start, end } = range(period);
  const [current, before] = await Promise.all([totals(period), totals(previous)]);

  // Trend: each day of the month, or each month of the year.
  const buckets =
    period.kind === "month"
      ? Array.from({ length: new Date(Date.UTC(period.year, period.month, 0)).getUTCDate() }, (_, index) => ({ label: String(index + 1), orders: 0, bookings: 0, count: 0 }))
      : MONTHS.map((label) => ({ label, orders: 0, bookings: 0, count: 0 }));
  const bucketOf = (date: Date) => {
    const parts = myt(date);
    return period.kind === "month" ? buckets[parts.day - 1] : buckets[parts.month];
  };
  for (const order of current.orders) {
    const bucket = bucketOf(order.createdAt);
    if (bucket) {
      bucket.orders += Number(order.total);
      bucket.count += 1;
    }
  }
  for (const booking of current.bookings) {
    const bucket = bucketOf(booking.createdAt);
    if (bucket) bucket.bookings += Number(booking.total);
  }
  const trend = buckets.map((bucket) => ({ ...bucket, orders: round2(bucket.orders), bookings: round2(bucket.bookings) }));

  // What sold: shop products by product, custom jerseys together.
  const items = await prisma.orderItem.findMany({
    where: { order: { ...SOLD_ORDER, createdAt: { gte: start, lt: end } } },
    select: { productId: true, itemName: true, quantity: true, price: true, previewImageUrl: true, customDesign: true, product: { select: { name: true } } },
  });
  const sold = new Map<string, { name: string; productId: number | null; quantity: number; revenue: number }>();
  let itemsSold = 0;
  for (const item of items) {
    itemsSold += item.quantity;
    const custom = !item.productId && (item.customDesign || item.previewImageUrl);
    const key = item.productId ? `p${item.productId}` : custom ? "custom" : `n${item.itemName ?? "Other"}`;
    const name = item.productId ? (item.product?.name ?? item.itemName ?? "Product") : custom ? "Custom jerseys (designed)" : (item.itemName ?? "Other");
    const row = sold.get(key) ?? { name, productId: item.productId, quantity: 0, revenue: 0 };
    row.quantity += item.quantity;
    row.revenue += Number(item.price) * item.quantity;
    sold.set(key, row);
  }
  const topProducts = [...sold.values()]
    .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
    .slice(0, 10)
    .map((row) => ({ ...row, revenue: round2(row.revenue) }));

  // How customers paid (orders).
  const payments = await prisma.payment.findMany({
    where: { status: "PAID", order: { ...SOLD_ORDER, createdAt: { gte: start, lt: end } } },
    select: { provider: true, method: true, amount: true },
  });
  const methods = new Map<string, { label: string; count: number; amount: number }>();
  for (const payment of payments) {
    const label = paymentLabel(payment.provider, payment.method);
    const row = methods.get(label) ?? { label, count: 0, amount: 0 };
    row.count += 1;
    row.amount += Number(payment.amount);
    methods.set(label, row);
  }
  const paymentMethods = [...methods.values()].sort((a, b) => b.amount - a.amount).map((row) => ({ ...row, amount: round2(row.amount) }));

  // Orders placed in the period, by where they are now.
  const statusRows = await prisma.order.groupBy({ by: ["status"], where: { createdAt: { gte: start, lt: end } }, _count: { _all: true } });
  const statusCounts = statusRows.map((row) => ({ status: row.status, count: row._count._all }));

  // Product ratings written in the period.
  const ratings = await prisma.productReview.aggregate({
    where: { createdAt: { gte: start, lt: end }, hidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });

  const lowStock = await prisma.productVariant.count({ where: { stock: { lte: LOW_STOCK_LIMIT }, product: { isActive: true } } });

  return {
    period: { ...period, label: periodLabel(period), start, end },
    previous: { ...previous, label: periodLabel(previous) },
    metrics: { ...current.metrics, itemsSold },
    previousMetrics: before.metrics,
    trend,
    topProducts,
    paymentMethods,
    statusCounts,
    reviews: { count: ratings._count._all, average: ratings._avg.rating ? round2(ratings._avg.rating) : null },
    lowStock,
    generatedAt: new Date(),
  };
}

const METHOD: Record<string, string> = { card: "Card", grabpay: "GrabPay", alipay: "Alipay", fpx: "FPX", wechat_pay: "WeChat Pay", link: "Link" };
// FUNGSI: paymentLabel - nama kaedah bayaran yang mudah dibaca, contoh "Stripe · Card".
function paymentLabel(provider: string, method: string | null) {
  if (provider === "STRIPE") return method ? (METHOD[method] ?? method) : "Stripe";
  if (provider === "BILLPLZ") return "Billplz";
  if (provider === "MANUAL_BANK_TRANSFER") return "Bank transfer";
  return provider.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

/** The earliest year with any order or booking (for the year picker). */
// FUNGSI: firstReportYear - tahun pesanan/tempahan pertama, supaya pilihan tahun laporan bermula dari situ.
export async function firstReportYear() {
  const [order, booking] = await Promise.all([
    prisma.order.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.facilityBooking.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  const dates = [order?.createdAt, booking?.createdAt].filter((date): date is Date => Boolean(date));
  return dates.length ? Math.min(...dates.map((date) => myt(date).year)) : myt(new Date()).year;
}

// Bahagian di bawah melukis laporan dalam format PDF (A4).
// --- PDF ----------------------------------------------------------------------------
// A4 portrait: company header, the headline figures (with change from the previous
// period), the sales trend as stacked bars (shop orders + pitch bookings), then
// tables for what sold, how customers paid and where the orders are now.

const INK = "#191919";
const MUTED = "#666666";
const LINE = "#e2e2e2";
const PANEL = "#f6f6f6";
const SHOP = "#257de0"; // series 1
const PITCH = "#f47230"; // series 2
const UP = "#008a17";
const DOWN = "#c0392b";
const LOGO = path.join(process.cwd(), "assets", "invoice-logo.png");

// rm, count, safe: format wang (RM 1,234.50), nombor, dan teks yang selamat dicetak dalam PDF.
const rm = (value: number) => `RM ${value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const count = (value: number) => value.toLocaleString("en-MY");
const safe = (text: string | null | undefined) =>
  (text ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, "-").replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");

// FUNGSI: change - peratus perubahan berbanding tempoh sebelumnya, contoh +12%.
function change(now: number, before: number) {
  if (!before) return now ? { text: "new", tone: UP } : { text: "no change", tone: MUTED };
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.5) return { text: "no change", tone: MUTED };
  return { text: `${pct > 0 ? "+" : "-"}${Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`, tone: pct > 0 ? UP : DOWN };
}

/** A tidy axis maximum (1, 2, 2.5, 5 × 10^n) and its step. */
// FUNGSI: niceScale - pilih nilai paksi graf yang 'bulat' (contoh 0, 500, 1000, 1500) supaya graf mudah dibaca.
function niceScale(max: number, ticks = 4) {
  if (max <= 0) return { top: ticks * 100, step: 100 };
  const raw = max / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((candidate) => candidate >= raw) ?? 10 * power;
  return { top: step * ticks, step };
}

// Jana PDF laporan jualan.
/**
 * FUNGSI: salesReportPdf
 * APA: Lukis laporan jualan sebagai PDF dengan PDFKit (tajuk, kotak angka utama, graf bar, jadual produk terlaris
 *   dan kaedah bayaran). OUTPUT: fail PDF dalam memori (Buffer) untuk dimuat turun oleh Admin.
 */
export async function salesReportPdf(report: SalesReport): Promise<Buffer> {
  const company = await getCompanySettings();
  const doc = new PDFDocument({
    size: "A4",
    margin: 44,
    bufferPages: true,
    info: { Title: `Sales report ${report.period.label}`, Author: safe(company.name), Subject: "Sales report" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const ensure = (space: number, y: number) => {
    if (y + space <= bottom()) return y;
    doc.addPage();
    return doc.page.margins.top;
  };

  // Header
  let y = doc.page.margins.top;
  if (fs.existsSync(LOGO)) doc.image(LOGO, left, y, { height: 40 });
  doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text("Sales report", left, y, { width, align: "right" });
  doc.font("Helvetica").fontSize(11).fillColor(MUTED).text(report.period.label, left, y + 26, { width, align: "right" });
  y += 54;
  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(safe(company.name), left, y);
  const companyLine = [company.registrationNumber, company.phone, company.email].filter(Boolean).join("  |  ");
  if (companyLine) doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(safe(companyLine), left, doc.y + 1, { width });
  const generated = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" }).format(report.generatedAt);
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(`Generated ${generated} (Malaysia time)  |  Compared with ${report.previous.label}`, left, doc.y + 1, { width });
  y = doc.y + 10;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor(INK).stroke();
  y += 14;

  // Headline figures: 4 per row
  const m = report.metrics;
  const p = report.previousMetrics;
  const tiles: { label: string; value: string; now: number; before: number; note?: string }[] = [
    { label: "Total sales", value: rm(m.revenue), now: m.revenue, before: p.revenue, note: "Shop orders + pitch bookings" },
    { label: "Shop orders", value: rm(m.orderRevenue), now: m.orderRevenue, before: p.orderRevenue, note: `${count(m.paidOrders)} paid orders` },
    { label: "Pitch bookings", value: rm(m.bookingRevenue), now: m.bookingRevenue, before: p.bookingRevenue, note: `${count(m.bookings)} bookings, ${count(m.bookingHours)} h` },
    { label: "Average order", value: rm(m.averageOrder), now: m.averageOrder, before: p.averageOrder },
    { label: "Items sold", value: count(m.itemsSold), now: m.itemsSold, before: NaN },
    { label: "New customers", value: count(m.newCustomers), now: m.newCustomers, before: p.newCustomers },
    { label: "Orders placed", value: count(m.allOrders), now: m.allOrders, before: p.allOrders, note: `${count(m.cancelled)} cancelled` },
    { label: "Discounts given", value: rm(m.discounts), now: m.discounts, before: p.discounts, note: `Shipping charged ${rm(m.shippingFees)}` },
  ];
  const gap = 8;
  const tileW = (width - gap * 3) / 4;
  const tileH = 64;
  tiles.forEach((tile, index) => {
    const tx = left + (index % 4) * (tileW + gap);
    const ty = y + Math.floor(index / 4) * (tileH + gap);
    doc.roundedRect(tx, ty, tileW, tileH, 6).fill(PANEL);
    doc.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(tile.label.toUpperCase(), tx + 9, ty + 8, { width: tileW - 18, characterSpacing: 0.4 });
    doc.font("Helvetica-Bold").fontSize(13).fillColor(INK).text(tile.value, tx + 9, ty + 21, { width: tileW - 18 });
    if (!Number.isNaN(tile.before)) {
      const delta = change(tile.now, tile.before);
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(delta.tone).text(delta.text, tx + 9, ty + 40, { continued: true });
      doc.font("Helvetica").fillColor(MUTED).text(" vs previous", { width: tileW - 18 });
    }
    if (tile.note) doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(safe(tile.note), tx + 9, ty + 51, { width: tileW - 18, lineBreak: false, ellipsis: true });
  });
  y += tileH * 2 + gap + 22;

  // Trend chart
  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(report.period.kind === "month" ? "Sales by day" : "Sales by month", left, y);
  // Legend (two series)
  const legend = [
    { label: "Shop orders", color: SHOP },
    { label: "Pitch bookings", color: PITCH },
  ];
  let lx = right;
  for (const item of [...legend].reverse()) {
    const textW = doc.font("Helvetica").fontSize(8).widthOfString(item.label);
    lx -= textW;
    doc.fillColor(MUTED).text(item.label, lx, y + 2, { lineBreak: false });
    lx -= 12;
    doc.roundedRect(lx, y + 3, 8, 8, 2).fill(item.color);
    lx -= 14;
  }
  y += 22;
  const chartH = 150;
  const axisW = 54;
  const plotX = left + axisW;
  const plotW = width - axisW;
  const maxTotal = Math.max(0, ...report.trend.map((bucket) => bucket.orders + bucket.bookings));
  const scale = niceScale(maxTotal);
  // Gridlines + axis labels (recessive)
  for (let value = 0; value <= scale.top + 1e-9; value += scale.step) {
    const gy = y + chartH - (value / scale.top) * chartH;
    doc.moveTo(plotX, gy).lineTo(right, gy).lineWidth(0.5).strokeColor(value === 0 ? "#bdbdbd" : LINE).stroke();
    const label = value >= 1000 ? `RM ${(value / 1000).toLocaleString("en-MY", { maximumFractionDigits: 1 })}k` : `RM ${value}`;
    doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(label, left, gy - 4, { width: axisW - 6, align: "right" });
  }
  const slot = plotW / report.trend.length;
  const barW = Math.max(3, Math.min(26, slot * 0.62));
  report.trend.forEach((bucket, index) => {
    const bx = plotX + index * slot + (slot - barW) / 2;
    const shopH = (bucket.orders / scale.top) * chartH;
    const pitchH = (bucket.bookings / scale.top) * chartH;
    const base = y + chartH;
    if (shopH > 0) doc.rect(bx, base - shopH, barW, shopH).fill(SHOP);
    // 2px surface gap between stacked segments
    if (pitchH > 0) doc.rect(bx, base - shopH - pitchH - (shopH > 0 ? 1.5 : 0), barW, pitchH).fill(PITCH);
    const showLabel = report.period.kind === "year" || index === 0 || (index + 1) % 5 === 0 || index === report.trend.length - 1;
    if (showLabel) doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(bucket.label, plotX + index * slot - 6, base + 4, { width: slot + 12, align: "center" });
  });
  y += chartH + 18;
  if (maxTotal === 0) {
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text("No paid sales in this period.", plotX, y - chartH / 2 - 26, { width: plotW, align: "center" });
  }

  // Tables
  const table = (title: string, columns: { label: string; width: number; align?: "left" | "right" }[], rows: string[][], empty: string) => {
    y = ensure(60, y + 8);
    doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(title, left, y);
    y += 18;
    const headH = 18;
    doc.rect(left, y, width, headH).fill(INK);
    let cx = left;
    for (const column of columns) {
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff").text(column.label, cx + 6, y + 5, { width: column.width - 12, align: column.align ?? "left" });
      cx += column.width;
    }
    y += headH;
    if (!rows.length) {
      doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(empty, left + 6, y + 6, { width: width - 12 });
      y += 22;
      return;
    }
    rows.forEach((row, rowIndex) => {
      y = ensure(18, y);
      if (rowIndex % 2 === 1) doc.rect(left, y, width, 18).fill(PANEL);
      let rx = left;
      row.forEach((cell, cellIndex) => {
        const column = columns[cellIndex]!;
        doc.font("Helvetica").fontSize(8.5).fillColor(INK).text(safe(cell), rx + 6, y + 5, { width: column.width - 12, align: column.align ?? "left", lineBreak: false, ellipsis: true });
        rx += column.width;
      });
      y += 18;
    });
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.5).strokeColor(LINE).stroke();
  };

  table(
    "Best sellers",
    [
      { label: "#", width: 26 },
      { label: "Item", width: width - 26 - 70 - 100 },
      { label: "Qty", width: 70, align: "right" },
      { label: "Sales", width: 100, align: "right" },
    ],
    report.topProducts.map((row, index) => [String(index + 1), row.name, count(row.quantity), rm(row.revenue)]),
    "Nothing sold in this period."
  );

  table(
    "How customers paid (shop orders)",
    [
      { label: "Method", width: width - 80 - 110 },
      { label: "Payments", width: 80, align: "right" },
      { label: "Amount", width: 110, align: "right" },
    ],
    report.paymentMethods.map((row) => [row.label, count(row.count), rm(row.amount)]),
    "No payments in this period."
  );

  const STATUS: Record<string, string> = { PENDING: "Pending", CONFIRMED: "Confirmed", PROCESSING: "Processing", COMPLETED: "Completed", CANCELLED: "Cancelled" };
  table(
    "Orders placed in this period, by status today",
    [
      { label: "Status", width: width - 100 },
      { label: "Orders", width: 100, align: "right" },
    ],
    ["PENDING", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"]
      .map((status) => [STATUS[status] ?? status, count(report.statusCounts.find((row) => row.status === status)?.count ?? 0)])
      .filter((row) => row[1] !== "0"),
    "No orders placed in this period."
  );

  y = ensure(50, y + 14);
  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text("Notes", left, y);
  const notes = [
    `Product reviews written: ${count(report.reviews.count)}${report.reviews.average ? ` (average ${report.reviews.average.toFixed(1)} of 5 stars)` : ""}.`,
    `Sizes at ${LOW_STOCK_LIMIT} units or fewer right now: ${count(report.lowStock)}.`,
    "Sales count paid shop orders and paid pitch bookings by the date they were placed (Malaysia time). Unpaid, failed and refunded orders are left out.",
  ];
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).list(notes, left, doc.y + 4, { width, bulletRadius: 1.5, textIndent: 10, lineGap: 2 });

  // Footer on every page
  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index++) {
    doc.switchToPage(pages.start + index);
    // Below the bottom margin: write it without starting a new page.
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - 30;
    doc.font("Helvetica").fontSize(7.5).fillColor(MUTED);
    doc.text(`${safe(company.name)} | Sales report ${report.period.label}`, left, fy, { width: width / 2, lineBreak: false });
    doc.text(`Page ${index + 1} of ${pages.count}`, left + width / 2, fy, { width: width / 2, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
