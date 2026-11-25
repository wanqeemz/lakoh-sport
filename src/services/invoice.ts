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

export async function getCompanySettings(): Promise<CompanyDetails> {
  const row = await prisma.companySettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  const { id: _id, updatedAt: _updatedAt, ...company } = row;
  return company;
}

const invoiceNumber = (id: number, issuedAt: Date) => `INV-${issuedAt.getFullYear()}-${String(id).padStart(5, "0")}`;

/** Issue the invoice of a paid order (once). Returns it, or null when the order isn't paid. */
export async function ensureInvoice(orderId: number) {
  const existing = await prisma.invoice.findUnique({ where: { orderId } });
  if (existing) return existing;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { paymentStatus: true } });
  if (!order || (order.paymentStatus !== "PAID" && order.paymentStatus !== "REFUNDED")) return null;
  const company = await getCompanySettings();
  try {
    return await prisma.$transaction(async (tx) => {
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

// --- PDF ----------------------------------------------------------------------

const INK = "#111a2e";
const MUTED = "#5b6475";
const LINE = "#d9dde5";
const LIME = "#b7e33a";
const GREEN = "#2f7d1f";
const LOGO = path.join(process.cwd(), "assets", "invoice-logo.png");

const money = (value: Prisma.Decimal | number | string) => `RM ${Number(value).toFixed(2)}`;
const day = (date: Date) => new Intl.DateTimeFormat("en-MY", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(date);
const dayTime = (date: Date) =>
  new Intl.DateTimeFormat("en-MY", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(date);
// The built-in PDF fonts only cover Latin text.
const safe = (text: string | null | undefined) => (text ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, "-").replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");

const METHOD: Record<string, string> = { card: "Card", grabpay: "GrabPay", alipay: "Alipay", fpx: "FPX online banking", wechat_pay: "WeChat Pay", link: "Link" };

function paymentLabel(payment: { provider: string; method: string | null } | null) {
  if (!payment) return "-";
  if (payment.provider === "STRIPE") return `Online (Stripe)${payment.method ? ` - ${METHOD[payment.method] ?? payment.method}` : ""}`;
  if (payment.provider === "MANUAL_BANK_TRANSFER") return "Bank transfer";
  if (payment.provider.startsWith("BILLPLZ")) return "Online banking (Billplz)";
  return payment.provider;
}

function sizeSummary(players: { size: string }[]) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.size, (counts.get(player.size) ?? 0) + 1);
  return [...counts].map(([size, count]) => `${size} x${count}`).join(", ");
}

/** The invoice of a paid order as a PDF, or null when the order isn't paid (or doesn't exist). */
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

  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Invoice ${invoice.number}`, Author: safe(company.name), Subject: `Order ${order.orderNumber}` } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;

  // Brand bar
  doc.rect(0, 0, doc.page.width, 8).fill(LIME);

  // Company (left) and invoice title (right)
  let y = 40;
  if (fs.existsSync(LOGO)) doc.image(LOGO, left, y, { height: 42 });
  else doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text(safe(company.name), left, y);
  doc.font("Helvetica-Bold").fontSize(24).fillColor(INK).text("INVOICE", left, y, { width, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor(MUTED).text(invoice.number, left, y + 30, { width, align: "right" });

  y = 96;
  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(safe(company.name), left, y);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  const companyLines = [
    company.registrationNumber && `Registration no.: ${company.registrationNumber}`,
    company.address,
    [company.phone, company.email].filter(Boolean).join("  |  "),
    company.website,
  ].filter((line): line is string => Boolean(line && line.trim()));
  doc.text(safe(companyLines.join("\n")), left, y + 15, { width: width * 0.55 });
  const companyBottom = doc.y;

  // Status stamp
  const refunded = order.paymentStatus === "REFUNDED";
  const stamp = refunded ? "REFUNDED" : "PAID";
  doc.roundedRect(right - 96, y, 96, 26, 4).lineWidth(1.5).stroke(refunded ? "#b42318" : GREEN);
  doc.font("Helvetica-Bold").fontSize(13).fillColor(refunded ? "#b42318" : GREEN).text(stamp, right - 96, y + 7, { width: 96, align: "center" });

  // Details block
  y = Math.max(companyBottom, y + 40) + 14;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(0.8).stroke(LINE);
  y += 12;
  const col = width / 3;
  const block = (x: number, title: string, lines: string[]) => {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(title.toUpperCase(), x, y, { width: col - 12, characterSpacing: 0.6 });
    doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(safe(lines.filter(Boolean).join("\n")), x, y + 13, { width: col - 12 });
    return doc.y;
  };
  const shipTo = [
    order.shippingName ?? order.customer.name,
    order.shippingPhone ?? "",
    order.shippingAddress ?? "",
    [order.shippingPostcode, order.shippingCity].filter(Boolean).join(" "),
    order.shippingState ?? "",
  ];
  const ends = [
    block(left, "Bill to", [order.customer.name, order.customer.email, order.customer.phone ?? ""]),
    block(left + col, "Ship to", shipTo),
    block(left + col * 2, "Invoice details", [
      `Invoice date: ${day(invoice.issuedAt)}`,
      `Order no.: ${order.orderNumber}`,
      `Order date: ${day(order.createdAt)}`,
      `Payment: ${paymentLabel(payment)}`,
      payment?.paidAt ? `Paid on: ${dayTime(payment.paidAt)}` : "",
      payment?.stripeSessionId ? `Ref.: ${payment.stripeSessionId.slice(0, 28)}...` : payment ? `Ref.: PAY-${payment.id}` : "",
    ]),
  ];
  y = Math.max(...ends) + 20;

  // Items table
  const cols = { no: left, desc: left + 26, qty: right - 210, unit: right - 150, amount: right - 75 };
  const header = () => {
    doc.rect(left, y, width, 22).fill(INK);
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
    doc.text("#", cols.no + 6, y + 7);
    doc.text("DESCRIPTION", cols.desc, y + 7);
    doc.text("QTY", cols.qty, y + 7, { width: 50, align: "right" });
    doc.text("UNIT PRICE", cols.unit, y + 7, { width: 70, align: "right" });
    doc.text("AMOUNT", cols.amount, y + 7, { width: 69, align: "right" });
    y += 22;
  };
  header();
  order.items.forEach((item, index) => {
    const name = item.itemName ?? item.product?.name ?? item.jerseyTemplate?.name ?? "Custom jersey";
    const details = [
      item.color ? `Color: ${item.color}` : "",
      item.players.length ? `Sizes: ${sizeSummary(item.players)} (${item.players.length} players)` : `Size: ${item.size}`,
      item.product?.code ? `Code: ${item.product.code}` : "",
      item.fabricName ? `Fabric: ${item.fabricName}` : "",
      item.playerName || item.playerNumber ? `Name / number: ${[item.playerName, item.playerNumber].filter(Boolean).join(" #")}` : "",
    ].filter(Boolean).join("  |  ");
    const descWidth = cols.qty - cols.desc - 10;
    doc.font("Helvetica-Bold").fontSize(9.5);
    const nameHeight = doc.heightOfString(safe(name), { width: descWidth });
    doc.font("Helvetica").fontSize(8.5);
    const detailHeight = doc.heightOfString(safe(details), { width: descWidth });
    const rowHeight = Math.max(30, nameHeight + detailHeight + 14);
    if (y + rowHeight > doc.page.height - 200) {
      doc.addPage();
      y = doc.page.margins.top;
      header();
    }
    if (index % 2 === 1) doc.rect(left, y, width, rowHeight).fill("#f5f7fa");
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(String(index + 1), cols.no + 6, y + 8);
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text(safe(name), cols.desc, y + 7, { width: descWidth });
    doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(safe(details), cols.desc, doc.y + 1, { width: descWidth });
    doc.font("Helvetica").fontSize(9.5).fillColor(INK);
    doc.text(String(item.quantity), cols.qty, y + 8, { width: 50, align: "right" });
    doc.text(money(item.price), cols.unit, y + 8, { width: 70, align: "right" });
    doc.text(money(Number(item.price) * item.quantity), cols.amount, y + 8, { width: 69, align: "right" });
    y += rowHeight;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.5).stroke(LINE);
  });

  // Totals
  const subtotal = order.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  y += 12;
  const totalsX = right - 230;
  const row = (label: string, value: string, bold = false) => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 11 : 9.5).fillColor(bold ? INK : MUTED).text(label, totalsX, y, { width: 140 });
    doc.fillColor(INK).text(value, totalsX + 140, y, { width: 90, align: "right" });
    y += bold ? 20 : 16;
  };
  row("Subtotal", money(subtotal));
  if (Number(order.discount) > 0) row(`Discount${order.promoCode ? ` (${safe(order.promoCode)})` : ""}`, `- ${money(order.discount)}`);
  row(`Delivery${order.shippingWeight ? ` (${(order.shippingWeight / 1000).toFixed(1)} kg)` : ""}`, Number(order.shippingFee) > 0 ? money(order.shippingFee) : "Free");
  doc.moveTo(totalsX, y).lineTo(right, y).lineWidth(0.8).stroke(LINE);
  y += 8;
  row("Total", money(order.total), true);
  row(refunded ? "Amount refunded" : "Amount paid", money(order.total));
  row("Balance due", money(0));

  // Note and footer
  y += 16;
  if (company.invoiceNote) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text("NOTE", left, y, { characterSpacing: 0.6 });
    doc.font("Helvetica").fontSize(9).fillColor(INK).text(safe(company.invoiceNote), left, y + 12, { width: width * 0.65 });
  }
  const footerY = doc.page.height - doc.page.margins.bottom - 24;
  doc.moveTo(left, footerY - 8).lineTo(right, footerY - 8).lineWidth(0.5).stroke(LINE);
  doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(
    `This is a computer-generated invoice; no signature is required.  ${safe(company.name)} - ${invoice.number}`,
    left,
    footerY,
    { width, align: "center", lineBreak: false }
  );

  doc.end();
  return { number: invoice.number, pdf: await done };
}
