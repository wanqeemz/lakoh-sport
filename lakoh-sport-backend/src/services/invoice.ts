// Servis INVOIS: keluarkan invois untuk pesanan yang sudah dibayar dan jana fail PDF.
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";

/**
 * Invoices for paid orders.
 *   ensureInvoice(orderId)  issue the invoice once the order is paid (safe to call again)
 *   invoicePdf(orderId)     the invoice as a PDF file (Buffer), issuing it if needed
 * Company details come from Office › Settings and are copied into the invoice
 * when it is issued.
 */

export type CompanyDetails = {
  name: string;
  registrationNumber: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  invoiceNote: string | null;
};

// Baca maklumat syarikat (nama, alamat, logo) dari tetapan Office.
// FUNGSI: getCompanySettings - maklumat syarikat semasa (dari Office > Settings) untuk dicetak pada invois.
export async function getCompanySettings(): Promise<CompanyDetails> {
  const row = await prisma.companySettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  const { id: _id, updatedAt: _updatedAt, ...company } = row;
  return company;
}

// invoiceNumber: nombor invois "INV-<tahun>-<id 5 digit>", contoh INV-2026-00002.
const invoiceNumber = (id: number, issuedAt: Date) => `INV-${issuedAt.getFullYear()}-${String(id).padStart(5, "0")}`;

// Keluarkan invois sekali sahaja selepas pesanan dibayar.
/** Issue the invoice of a paid order (once). Returns it, or null when the order isn't paid. */
/**
 * FUNGSI: ensureInvoice
 * APA: Pastikan pesanan yang DIBAYAR ada invois; cipta sekali sahaja.
 * LANGKAH:
 *   1. Sudah ada invois -> pulangkan yang sedia ada (invois tidak pernah dicipta dua kali).
 *   2. Pesanan belum dibayar -> null (tiada invois).
 *   3. Cipta invois dengan SALINAN maklumat syarikat semasa, supaya invois lama tidak berubah walaupun
 *      maklumat syarikat ditukar kemudian. Nombor sementara TMP-..., kemudian nombor sebenar dari id invois.
 *   4. Jika dua permintaan mencipta serentak (contoh bayaran direkod semasa pelanggan memuat turun), pesanan dikunci
 *      supaya yang kedua menunggu dan menerima invois yang sama. Kekangan unik (P2002) ialah perlindungan terakhir.
 */
export async function ensureInvoice(orderId: number) {
  const existing = await prisma.invoice.findUnique({ where: { orderId } });
  if (existing) return existing;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { paymentStatus: true } });
  if (!order || (order.paymentStatus !== "PAID" && order.paymentStatus !== "REFUNDED")) return null;
  const company = await getCompanySettings();
  try {
    return await prisma.$transaction(async (tx) => {
      // One at a time per order: the payment itself and a download may ask for the invoice at the same moment.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const issued = await tx.invoice.findUnique({ where: { orderId } });
      if (issued) return issued;
      const issuedAt = new Date();
      const created = await tx.invoice.create({ data: { orderId, number: `TMP-${orderId}`, issuedAt, company } });
      return tx.invoice.update({ where: { id: created.id }, data: { number: invoiceNumber(created.id, issuedAt) } });
    });
  } catch (error) {
    // Issued at the same moment by another request.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.invoice.findUnique({ where: { orderId } });
    }
    throw error;
  }
}

// Bahagian di bawah melukis invois dalam format PDF.
// --- PDF ----------------------------------------------------------------------
// Layout: classic black & white invoice (logo and company top left, INVOICE and
// balance due top right, Bill To / Ship To and the invoice details, a black-header
// items table, totals with a shaded Balance Due row, then notes and terms).

const INK = "#111111";
const MUTED = "#6b6b6b";
const LINE = "#dddddd";
const SHADE = "#efefef";
const LOGO = path.join(process.cwd(), "assets", "invoice-logo.png");
const SERIF = "Times-Roman";
const SERIF_BOLD = "Times-Bold";

// money, day, dayTime, safe: format wang dan tarikh waktu Malaysia, dan teks yang selamat untuk fon PDF.
const money = (value: Prisma.Decimal | number | string) => Number(value).toFixed(2);
const day = (date: Date) => new Intl.DateTimeFormat("en-MY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(date);
const dayTime = (date: Date) =>
  new Intl.DateTimeFormat("en-MY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(date);
// The built-in PDF fonts only cover Latin text.
const safe = (text: string | null | undefined) => (text ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, "-").replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");

const METHOD: Record<string, string> = { card: "Card", grabpay: "GrabPay", alipay: "Alipay", fpx: "FPX online banking", wechat_pay: "WeChat Pay", link: "Link" };

// FUNGSI: paymentLabel - kaedah bayaran untuk dicetak pada invois.
function paymentLabel(payment: { provider: string; method: string | null } | null) {
  if (!payment) return "-";
  if (payment.provider === "STRIPE") return `Stripe${payment.method ? ` - ${METHOD[payment.method] ?? payment.method}` : ""}`;
  if (payment.provider === "MANUAL_BANK_TRANSFER") return "Bank transfer";
  if (payment.provider.startsWith("BILLPLZ")) return "Online banking (Billplz)";
  return payment.provider;
}

// FUNGSI: sizeSummary - ringkasan saiz jersi custom untuk invois, contoh "M×3, L×2".
function sizeSummary(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return [...counts].map(([size, count]) => `${size} x${count}`).join(", ");
}

// Jana PDF invois untuk dimuat turun oleh pelanggan atau admin.
/** The invoice of a paid order as a PDF, or null when the order isn't paid (or doesn't exist). */
/**
 * FUNGSI: invoicePdf
 * APA: Hasilkan PDF invois untuk satu pesanan yang dibayar (logo, maklumat syarikat, bil kepada, hantar ke,
 *   jadual barang, subtotal, diskaun, penghantaran, jumlah). OUTPUT: { number, pdf } atau null jika belum dibayar.
 */
export async function invoicePdf(orderId: number): Promise<{ number: string; pdf: Buffer } | null> {
  const invoice = await ensureInvoice(orderId);
  if (!invoice) return null;
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      customer: { select: { name: true, email: true, phone: true } },
      items: { include: { product: { select: { name: true, code: true } }, jerseyTemplate: { select: { name: true } }, players: { select: { size: true } } }, orderBy: { id: "asc" } },
      payments: { where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 1 },
    },
  });
  const company = invoice.company as CompanyDetails;
  const payment = order.payments[0] ?? null;
  const refunded = order.paymentStatus === "REFUNDED";

  const doc = new PDFDocument({ size: "A4", margin: 52, info: { Title: `Invoice ${invoice.number}`, Author: safe(company.name), Subject: `Order ${order.orderNumber}` } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;
  const half = width / 2;

  // --- Top: logo + company (left), INVOICE + balance due (right)
  let y = 50;
  if (fs.existsSync(LOGO)) doc.image(LOGO, left, y, { height: 48 });
  doc.font(SERIF).fontSize(30).fillColor(INK).text("INVOICE", left + half, y - 4, { width: half, align: "right" });
  doc.font(SERIF_BOLD).fontSize(10.5).text(`Invoice# ${invoice.number}`, left + half, y + 32, { width: half, align: "right" });
  doc.font(SERIF_BOLD).fontSize(8.5).fillColor(INK).text(refunded ? "Amount Refunded" : "Balance Due", left + half, y + 60, { width: half, align: "right" });
  doc.font(SERIF_BOLD).fontSize(14).text(`RM ${money(refunded ? order.total : 0)}`, left + half, y + 71, { width: half, align: "right" });

  y = fs.existsSync(LOGO) ? y + 60 : y;
  doc.font(SERIF_BOLD).fontSize(12).fillColor(INK).text(safe(company.name), left, y, { width: half });
  const companyLines = [
    company.registrationNumber && `(${company.registrationNumber})`,
    company.address,
    company.phone && `Tel: ${company.phone}`,
    company.email,
    company.website,
  ].filter((line): line is string => Boolean(line && line.trim()));
  doc.font(SERIF).fontSize(9.5).fillColor(INK).text(safe(companyLines.join("\n")), left, doc.y + 2, { width: half - 20, lineGap: 1 });
  y = Math.max(doc.y, 160) + 28;

  // --- Bill To / Ship To (left) and invoice details (right)
  const top = y;
  doc.font(SERIF).fontSize(10).fillColor(INK).text("Bill To", left, y);
  doc.font(SERIF_BOLD).fontSize(10).text(safe(order.customer.name), left, doc.y);
  doc.font(SERIF).fontSize(9.5).text(safe([order.customer.email, order.customer.phone].filter(Boolean).join("\n")), left, doc.y, { width: half - 30, lineGap: 1 });
  doc.moveDown(0.8);
  doc.font(SERIF).fontSize(10).text("Ship To", left, doc.y);
  doc.font(SERIF_BOLD).fontSize(10).text(safe(order.shippingName ?? order.customer.name), left, doc.y);
  const shipLines = [order.shippingPhone, order.shippingAddress, [order.shippingPostcode, order.shippingCity].filter(Boolean).join(" "), order.shippingState].filter(
    (line): line is string => Boolean(line && line.trim())
  );
  doc.font(SERIF).fontSize(9.5).text(safe(shipLines.join("\n")), left, doc.y, { width: half - 30, lineGap: 1 });
  const leftBottom = doc.y;

  const details: [string, string][] = [
    ["Invoice Date :", day(invoice.issuedAt)],
    ["Order No. :", order.orderNumber],
    ["Order Date :", day(order.createdAt)],
    ["Terms :", refunded ? "Refunded" : "Paid"],
    ["Payment :", paymentLabel(payment)],
    ...(payment?.paidAt ? ([["Paid On :", dayTime(payment.paidAt)]] as [string, string][]) : []),
  ];
  let dy = top;
  for (const [label, value] of details) {
    doc.font(SERIF).fontSize(10).fillColor(INK).text(label, left + half - 10, dy, { width: half * 0.45, align: "right" });
    doc.font(SERIF).fontSize(9.5).text(safe(value), left + half + half * 0.45, dy + 0.5, { width: half * 0.55, align: "right" });
    dy += 19;
  }
  y = Math.max(leftBottom, dy) + 26;

  // --- Items table
  const cols = { no: left, desc: left + 34, qty: right - 200, rate: right - 135, amount: right - 75 };
  const header = () => {
    doc.rect(left, y, width, 26).fill(INK);
    doc.font(SERIF).fontSize(9.5).fillColor("#ffffff");
    doc.text("#", cols.no, y + 8, { width: 26, align: "center" });
    doc.text("Item & Description", cols.desc, y + 8);
    doc.text("Qty", cols.qty, y + 8, { width: 50, align: "right" });
    doc.text("Rate", cols.rate, y + 8, { width: 60, align: "right" });
    doc.text("Amount", cols.amount, y + 8, { width: 67, align: "right" });
    y += 26 + 8;
  };
  header();
  order.items.forEach((item, index) => {
    const name = item.itemName ?? item.product?.name ?? item.jerseyTemplate?.name ?? "Custom jersey";
    const description = [
      item.product?.code ? `Code: ${item.product.code}` : "",
      item.color ? `Color: ${item.color}` : "",
      item.players.length ? `Sizes: ${sizeSummary(item.players)} (${item.players.length} players)` : `Size: ${item.size}`,
      item.fabricName ? `Fabric: ${item.fabricName}` : "",
      item.playerName || item.playerNumber ? `Name / number: ${[item.playerName, item.playerNumber].filter(Boolean).join(" #")}` : "",
    ].filter(Boolean).join(", ");
    const descWidth = cols.qty - cols.desc - 12;
    doc.font(SERIF).fontSize(10);
    const nameHeight = doc.heightOfString(safe(name), { width: descWidth });
    doc.fontSize(9);
    const descHeight = doc.heightOfString(safe(description), { width: descWidth });
    const rowHeight = nameHeight + descHeight + 16;
    if (y + rowHeight > doc.page.height - 230) {
      doc.addPage();
      y = doc.page.margins.top;
      header();
    }
    doc.font(SERIF).fontSize(10).fillColor(INK).text(String(index + 1), cols.no, y, { width: 26, align: "center" });
    doc.text(safe(name), cols.desc, y, { width: descWidth });
    doc.fontSize(9).fillColor(MUTED).text(safe(description), cols.desc, doc.y + 1, { width: descWidth });
    doc.fontSize(10).fillColor(INK);
    doc.text(String(item.quantity), cols.qty, y, { width: 50, align: "right" });
    doc.text(money(item.price), cols.rate, y, { width: 60, align: "right" });
    doc.text(money(Number(item.price) * item.quantity), cols.amount, y, { width: 67, align: "right" });
    y += rowHeight;
  });
  doc.moveTo(left, y).lineTo(right, y).lineWidth(0.6).stroke(LINE);

  // --- Totals
  const subtotal = order.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  y += 14;
  const labelX = right - 260;
  const row = (label: string, value: string, bold = false) => {
    doc.font(bold ? SERIF_BOLD : SERIF).fontSize(10).fillColor(INK).text(label, labelX, y, { width: 170, align: "right" });
    doc.text(value, right - 82, y, { width: 74, align: "right" });
    y += 24;
  };
  row("Sub Total", money(subtotal));
  if (Number(order.discount) > 0) row(`Discount${order.promoCode ? ` (${safe(order.promoCode)})` : ""}`, `-${money(order.discount)}`);
  row(`Delivery${order.shippingWeight ? ` (${(order.shippingWeight / 1000).toFixed(1)} kg)` : ""}`, money(order.shippingFee));
  row("Grand Total (RM)", money(order.total), true);
  row(refunded ? "Amount Refunded" : "Amount Paid", `(-) ${money(order.total)}`);
  // Shaded balance row
  y += 2;
  doc.rect(labelX - 30, y - 9, right - labelX + 30, 30).fill(SHADE);
  doc.font(SERIF_BOLD).fontSize(10.5).fillColor(INK).text("Balance Due", labelX, y, { width: 170, align: "right" });
  doc.text(`RM ${money(0)}`, right - 92, y, { width: 84, align: "right" });
  y += 46;

  // --- Notes, payment and terms
  if (y > doc.page.height - 190) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  doc.font(SERIF).fontSize(10.5).fillColor(INK).text("Notes", left, y);
  doc.font(SERIF).fontSize(9).text(safe(company.invoiceNote?.trim() || "Thank you for your business."), left, y + 16, { width: half - 40 });
  const notesBottom = doc.y;
  doc.font(SERIF).fontSize(10.5).text("Payment", left + half - 40, y);
  doc.font(SERIF).fontSize(9).text(
    safe([paymentLabel(payment), payment?.paidAt ? `Paid on ${dayTime(payment.paidAt)}` : "", payment?.stripeSessionId ? `Ref.: ${payment.stripeSessionId.slice(0, 30)}...` : payment ? `Ref.: PAY-${payment.id}` : ""].filter(Boolean).join("\n")),
    left + half - 40,
    y + 16,
    { width: half + 40 }
  );
  y = Math.max(notesBottom, doc.y) + 20;
  doc.font(SERIF).fontSize(10.5).text("Terms & Conditions", left, y);
  doc.font(SERIF).fontSize(8.5).fillColor(INK).text(
    safe(
      `Goods are sold under the ${company.name} terms${company.website ? ` (${company.website.replace(/\/$/, "")}/terms)` : ""}. ` +
        "This is a computer-generated invoice; no signature is required."
    ),
    left,
    y + 16,
    { width }
  );

  doc.end();
  return { number: invoice.number, pdf: await done };
}
