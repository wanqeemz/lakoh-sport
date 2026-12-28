// PENJADUAL TUGAS (setiap 5 minit): peringatan perlawanan, pesanan diterima automatik,
// amaran stok rendah dan makluman stok kembali.
import prisma from "../config/prisma";
import { notifyAdmins, notifyCustomer } from "./notifications";
import { AUTO_RECEIVE_DAYS, markOrderReceived } from "./order-received";

/**
 * Jobs that run on a timer while the API is up (every few minutes):
 *   - match reminders: "Your match starts in 1 hour" (bell, phone, email) for paid pitch bookings
 *   - shipped orders the customer never confirmed are marked received after AUTO_RECEIVE_DAYS
 *   - low stock: the office hears once when a size/colour drops to LOW_STOCK_LIMIT or below
 *   - back in stock: customers who asked "Notify me" hear once it can be bought again
 * Each job is safe to run again: notifications use dedupe keys or a "sent" date.
 */

// Stok dianggap rendah apabila tinggal 5 unit atau kurang.
// LOW_STOCK_LIMIT: varian dengan 5 unit atau kurang dianggap stok rendah.
export const LOW_STOCK_LIMIT = 5;
const MINUTE = 60_000;
const REMINDER_BEFORE = 60 * MINUTE;

// klTime: format masa Kuala Lumpur untuk mesej, contoh "8:00 pm".
const klTime = (date: Date) =>
  new Intl.DateTimeFormat("en-MY", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kuala_Lumpur" }).format(date);

// variantLabel: nama varian untuk mesej, contoh "RD06 · size M".
const variantLabel = (color: string, size: string) => (color ? `${color} · size ${size}` : `size ${size}`);

/** Paid bookings starting within the next hour (booked at least an hour ahead) get one reminder. */
// Peringatan 1 jam sebelum perlawanan bagi tempahan yang sudah dibayar.
/**
 * FUNGSI: sendMatchReminders
 * APA: Hantar peringatan kepada pelanggan kira-kira 1 JAM sebelum perlawanan bagi tempahan yang DIBAYAR.
 * dedupeKey memastikan setiap tempahan hanya mendapat satu peringatan walaupun penjadual berjalan berkali-kali.
 */
export async function sendMatchReminders(now = new Date()) {
  const bookings = await prisma.facilityBooking.findMany({
    where: {
      status: "CONFIRMED",
      paymentStatus: "PAID",
      startsAt: { gt: now, lte: new Date(now.getTime() + REMINDER_BEFORE) },
    },
    select: { id: true, customerId: true, facilityName: true, location: true, startsAt: true, createdAt: true, homeTeam: true, awayTeam: true },
    take: 200,
  });
  for (const booking of bookings) {
    // Booked less than an hour before kick-off: they already know.
    if (booking.startsAt.getTime() - booking.createdAt.getTime() < REMINDER_BEFORE) continue;
    const minutes = Math.max(1, Math.round((booking.startsAt.getTime() - now.getTime()) / MINUTE));
    const when = minutes >= 50 ? "in 1 hour" : `in ${minutes} minutes`;
    const match = booking.homeTeam && booking.awayTeam ? `${booking.homeTeam} vs ${booking.awayTeam}` : "Your match";
    await notifyCustomer(
      booking.customerId,
      {
        type: "MATCH_REMINDER",
        title: `${match} starts ${when}`,
        body: `${booking.facilityName}, ${booking.location} at ${klTime(booking.startsAt)}. See you on the pitch!`,
        link: "/profile/bookings",
        dedupeKey: `match-reminder-${booking.id}`,
      },
      { email: true }
    );
  }
}

/** Shipped long enough ago and still not confirmed by the customer. */
// Tandakan pesanan sebagai diterima jika pelanggan tidak sahkan selepas 7 hari.
/**
 * FUNGSI: autoReceiveOrders
 * APA: Pesanan yang sudah DIHANTAR tetapi pelanggan tidak menekan "Order received" selepas 7 hari (AUTO_RECEIVE_DAYS)
 *   ditanda diterima secara automatik (markOrderReceived(..., "auto")), supaya pesanan tidak tergantung selamanya.
 */
export async function autoReceiveOrders(now = new Date()) {
  const cutoff = new Date(now.getTime() - AUTO_RECEIVE_DAYS * 24 * 60 * MINUTE);
  const orders = await prisma.order.findMany({
    where: { status: { notIn: ["CANCELLED", "COMPLETED"] }, shippingStatus: "SHIPPED", shippedAt: { lte: cutoff } },
    select: { id: true },
    take: 100,
  });
  for (const order of orders) {
    const outcome = await markOrderReceived(order.id, "auto");
    if (!outcome.ok && outcome.status >= 500) console.error(`Auto-receive order ${order.id}:`, outcome.message);
  }
}

/** Tell the office (once per drop) which sizes are running low; reset when restocked. */
// Maklumkan Office saiz/warna yang stoknya rendah.
/**
 * FUNGSI: lowStockAlerts
 * APA: Maklumkan Office tentang varian yang stoknya jatuh ke 5 atau kurang. Setiap varian hanya diberitahu sekali
 *   (lowStockNotifiedAt), dan tanda itu dibuang bila stok ditambah semula.
 */
export async function lowStockAlerts() {
  await prisma.productVariant.updateMany({
    where: { lowStockNotifiedAt: { not: null }, stock: { gt: LOW_STOCK_LIMIT } },
    data: { lowStockNotifiedAt: null },
  });
  const low = await prisma.productVariant.findMany({
    where: { lowStockNotifiedAt: null, stock: { lte: LOW_STOCK_LIMIT }, product: { isActive: true } },
    select: { id: true, productId: true, color: true, size: true, stock: true, product: { select: { name: true } } },
    orderBy: { stock: "asc" },
    take: 50,
  });
  if (!low.length) return;
  const stamp = new Date();
  await prisma.productVariant.updateMany({ where: { id: { in: low.map((variant) => variant.id) } }, data: { lowStockNotifiedAt: stamp } });
  const out = low.filter((variant) => variant.stock <= 0);
  const variant = low.length === 1 ? low[0] : undefined;
  if (variant) {
    await notifyAdmins(
      {
        type: "LOW_STOCK",
        title: variant.stock <= 0 ? `Sold out: ${variant.product.name}` : `Low stock: ${variant.product.name}`,
        body: `${variantLabel(variant.color, variant.size)}: ${variant.stock <= 0 ? "none left" : `${variant.stock} left`}. Restock it in Products.`,
        link: `/office/products/${variant.productId}`,
        dedupeKey: `low-stock-${variant.id}-${stamp.getTime()}`,
      },
      ["ADMIN", "SALES_ADMIN"]
    );
    return;
  }
  const names = [...new Set(low.map((variant) => variant.product.name))];
  await notifyAdmins(
    {
      type: "LOW_STOCK",
      title: `${low.length} sizes running low${out.length ? ` (${out.length} sold out)` : ""}`,
      body: `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}. See Inventory watch on the dashboard.`,
      link: "/office/dashboard#inventory",
      dedupeKey: `low-stock-batch-${stamp.getTime()}`,
    },
    ["ADMIN", "SALES_ADMIN"]
  );
}

/** Customers waiting for a sold-out size hear (once) when it can be bought again. */
// Maklumkan pelanggan yang menekan 'Notify me' apabila stok ada semula.
/**
 * FUNGSI: backInStockAlerts
 * APA: Pelanggan yang menekan "Notify me" untuk saiz/warna yang habis diberitahu (loceng, telefon, email)
 *   bila stok ada semula. Setiap permintaan hanya diberitahu sekali (notifiedAt).
 */
export async function backInStockAlerts() {
  const alerts = await prisma.stockAlert.findMany({
    where: { notifiedAt: null, product: { isActive: true } },
    select: { id: true, customerId: true, productId: true, color: true, size: true, product: { select: { name: true } } },
    take: 300,
  });
  if (!alerts.length) return;
  const variants = await prisma.productVariant.findMany({
    where: { productId: { in: [...new Set(alerts.map((alert) => alert.productId))] }, stock: { gt: 0 } },
    select: { productId: true, color: true, size: true },
  });
  const inStock = new Set(variants.map((variant) => `${variant.productId}|${variant.color}|${variant.size}`));
  for (const alert of alerts) {
    if (!inStock.has(`${alert.productId}|${alert.color}|${alert.size}`)) continue;
    // Claim it first so two runs can't both send.
    const claimed = await prisma.stockAlert.updateMany({ where: { id: alert.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
    if (!claimed.count) continue;
    await notifyCustomer(
      alert.customerId,
      {
        type: "BACK_IN_STOCK",
        title: `Back in stock: ${alert.product.name}`,
        body: `${variantLabel(alert.color, alert.size)} is available again. Grab it before it sells out.`,
        link: `/products/${alert.productId}`,
        dedupeKey: `back-in-stock-${alert.id}`,
      },
      { email: true }
    );
  }
}

const JOBS: [string, () => Promise<void>][] = [
  ["match reminders", () => sendMatchReminders()],
  ["auto-receive orders", () => autoReceiveOrders()],
  ["low stock alerts", lowStockAlerts],
  ["back in stock alerts", backInStockAlerts],
];

let running = false;

/** One pass over every job (one at a time; a failing job doesn't stop the others). */
// Jalankan semua tugas satu demi satu.
// FUNGSI: runScheduledJobs - jalankan semua tugas di atas SATU DEMI SATU; jika satu gagal, yang lain tetap dijalankan.
export async function runScheduledJobs() {
  if (running) return;
  running = true;
  try {
    for (const [name, job] of JOBS) {
      try {
        await job();
      } catch (error) {
        console.error(`Scheduled job "${name}" failed:`, error instanceof Error ? error.message : error);
      }
    }
  } finally {
    running = false;
  }
}

/** Start the timer (every 5 minutes; first pass shortly after start-up). */
// Mulakan pemasa setiap 5 minit.
/**
 * FUNGSI: startScheduler
 * APA: Mulakan penjadual: jalankan semua tugas sekarang, kemudian setiap 5 minit selagi server berjalan.
 * .unref() bermaksud pemasa ini tidak menghalang server daripada berhenti bila perlu.
 */
export function startScheduler(intervalMs = 5 * MINUTE) {
  setTimeout(() => void runScheduledJobs(), 15_000).unref();
  setInterval(() => void runScheduledJobs(), intervalMs).unref();
}
