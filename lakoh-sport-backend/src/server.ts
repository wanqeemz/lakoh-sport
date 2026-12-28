// TITIK MULA BACKEND (Express API, port 5000).
// Fail ini mencipta pelayan, memasang middleware, mendaftar semua route /api/...
// dan memulakan tugas berjadual (scheduler).
// Baca .env DAHULU (import pertama), sebelum modul lain memerlukan JWT_SECRET dan lain-lain.
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";

import productsRoutes from "./routes/products.routes";
import customersRouter from "./routes/customers.routes";
import ordersRouter from "./routes/orders.routes";
import adminRouter from "./routes/admin.routes";
import paymentRoutes from "./routes/payments";
import jerseyDesignsRouter, { adminJerseyDesignsRouter } from "./routes/jersey-designs.routes";
import { customJerseyRouter } from "./routes/custom-jersey.routes";
import { orderPaymentsRouter } from "./routes/order-payments.routes";
import { stripeWebhookRouter } from "./routes/stripe-webhook.routes";

import { adminCustomersRouter } from "./routes/admin-customers.routes";

import { adminSettingsRouter } from "./routes/admin-settings.routes";

import { adminDashboardRouter } from "./routes/admin-dashboard.routes";

import { facilitiesRouter, facilityBookingsRouter, adminFacilitiesRouter } from "./routes/facilities.routes";
import { adminShippingRouter, shippingRouter } from "./routes/shipping.routes";
import { expireUnpaidBookings, facilityPaymentsRouter } from "./routes/facility-payments.routes";
import { adminFabricsRouter, fabricsRouter } from "./routes/fabrics.routes";
import { adminPromoRouter, promoRouter } from "./routes/promo.routes";
import { adminNotificationsRouter, notificationsRouter } from "./routes/notifications.routes";
import { adminPushRouter, pushRouter } from "./routes/push.routes";
import { adminProductReviewsRouter, orderReviewsRouter } from "./routes/order-reviews.routes";
import { adminChatRouter, chatRouter } from "./routes/chat.routes";
import { adminSizeChartsRouter, sizeChartsRouter } from "./routes/size-charts.routes";
import { adminSizesRouter, sizesRouter } from "./routes/sizes.routes";
import { startScheduler } from "./services/scheduler";
import { goLiveCheck } from "./utils/go-live-check";
import { stockAlertsRouter, wishlistRouter } from "./routes/wishlist.routes";
import { adminReportsRouter } from "./routes/admin-reports.routes";
import { companyRouter } from "./routes/company.routes";

// Cipta aplikasi Express.
const app = express();
// Don't advertise the framework in every API response.
app.disable("x-powered-by");
// Live, requests arrive through one reverse proxy (Caddy). Use the visitor address it adds, not the proxy's own,
// or the rate limits (sign-in, codes, promo checks) would be shared by everyone.
// Di server sebenar, semua permintaan masuk melalui SATU proksi (Caddy). Ambil IP pelawat yang ditambah oleh Caddy;
// jika tidak, had cubaan (log masuk, kod email, promo) dikongsi oleh semua pelawat.
app.set("trust proxy", 1);

// Stripe signs the raw body: this must come before the JSON parser.
/**
 * WEBHOOK STRIPE DIPASANG PERTAMA: Stripe menandatangani badan mesej yang ASAL.
 * express.json() (di bawah) menukar badan kepada objek, dan selepas itu tandatangan tidak boleh disemak lagi.
 */
app.use("/api/payments/stripe/webhook", stripeWebhookRouter);
// Baca data borang (application/x-www-form-urlencoded) ke dalam req.body.
app.use(express.urlencoded({ extended: true }));
// Baca badan JSON ke dalam req.body untuk semua route di bawah.
app.use(express.json());

// Invoice downloads read their file name from Content-Disposition.
/**
 * CORS: benarkan pelayar memanggil API ini dari laman web kita.
 * exposedHeaders: pelayar dibenarkan membaca Content-Disposition, supaya invois yang dimuat turun ada nama fail yang betul.
 */
app.use(cors({ exposedHeaders: ["Content-Disposition"] }));

// Hidangkan fail yang dimuat naik (gambar produk, logo, lampiran chat) dari folder uploads.
app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"), {
    setHeaders(res, filePath) {
      // Never let the browser guess a type; chat documents download instead of opening.
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (/[\\/]chat[\\/]/.test(filePath) && !/\.(png|jpe?g|webp|gif)$/i.test(filePath)) {
        res.setHeader("Content-Disposition", "attachment");
      }
    },
  })
);

// Route semakan ringkas: untuk memastikan API sedang berjalan.
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Lakoh Sport API is running",
  });
});

// === Pendaftaran semua route API ===
// Setiap baris app.use menyambungkan satu URL kepada satu fail dalam folder routes/.
// Before the products and orders routers: /api/products/:id/reviews, /api/orders/:id/received …
/**
 * SUSUNAN PENTING: Express memeriksa route dari atas ke bawah. Route yang lebih khusus didaftarkan dahulu
 * supaya tidak "ditelan" oleh route yang lebih umum.
 */
app.use("/api", orderReviewsRouter);
app.use("/api/products", productsRoutes);
app.use("/api/customers", customersRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/admin/customers", adminCustomersRouter);
app.use("/api/admin/settings", adminSettingsRouter);
app.use("/api/admin/shipping-settings", adminShippingRouter);
app.use("/api/admin/jersey-fabrics", adminFabricsRouter);
app.use("/api/jersey-fabrics", fabricsRouter);
app.use("/api/admin/promo-codes", adminPromoRouter);
app.use("/api/promo-codes", promoRouter);
app.use("/api/admin/notifications", adminNotificationsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/admin/push", adminPushRouter);
app.use("/api/push", pushRouter);
app.use("/api/admin/chat", adminChatRouter);
app.use("/api/chat", chatRouter);
app.use("/api/admin/size-charts", adminSizeChartsRouter);
app.use("/api/size-charts", sizeChartsRouter);
app.use("/api/admin/sizes", adminSizesRouter);
app.use("/api/sizes", sizesRouter);
app.use("/api/shipping", shippingRouter);
app.use("/api/admin/dashboard", adminDashboardRouter);
app.use("/api/admin/reports", adminReportsRouter);
app.use("/api/wishlist", wishlistRouter);
app.use("/api/stock-alerts", stockAlertsRouter);
app.use("/api/company", companyRouter);
app.use("/api/admin/jersey-designs", adminJerseyDesignsRouter);
app.use("/api/admin/product-reviews", adminProductReviewsRouter);
/**
 * Facilities dan Facility Bookings untuk Office dipasang dengan corak (regex) khas, sebelum adminRouter umum,
 * supaya hanya alamat /api/admin/facilities... dan /api/admin/facility-bookings... masuk ke router ini.
 */
app.use(/^\/api\/admin(?=\/(?:facilities|facility-bookings)(?:\/|$))/, adminFacilitiesRouter);
app.use("/api/admin", adminRouter);
app.use("/api/payments", paymentRoutes);
app.use("/api/jersey-designs", jerseyDesignsRouter);
app.use("/api/custom-jersey", customJerseyRouter);
app.use("/api/facilities", facilitiesRouter);
app.use("/api/facility-bookings", facilityBookingsRouter);
app.use("/api", facilityPaymentsRouter);
app.use("/api", orderPaymentsRouter);

// A background task that fails (an email, a notification) must not stop the whole API.
// Ralat tugas latar belakang direkodkan sahaja; API terus berjalan.
// Jika tugas latar belakang gagal (contoh email tidak terhantar), ralat hanya dicatat. Server tidak berhenti.
process.on("unhandledRejection", (reason) => console.error("Unhandled rejection:", reason));

// Mulakan pelayan pada port 5000.
const PORT = 5000;

app.listen(PORT, () => {
  console.log(`Lakoh Sport API running on port ${PORT}`);
  goLiveCheck();
});

// === Tugas berjadual ===
// Release expired pitch holds (and their payment links) every minute.
/**
 * sweepBookings: setiap 1 minit, lepaskan slot padang yang ditahan tetapi tidak dibayar dalam 15 minit,
 * dan tutup pautan bayarannya, supaya slot itu boleh ditempah orang lain semula.
 */
const sweepBookings = () =>
  expireUnpaidBookings().catch((error) => console.error("Expiring pitch holds failed:", error instanceof Error ? error.message : error));
void sweepBookings();
setInterval(sweepBookings, 60_000).unref();

// Match reminders, automatic "order received", low-stock and back-in-stock alerts (every 5 minutes).
// Mulakan kerja berjadual (lihat services/scheduler.ts): peringatan perlawanan, pesanan diterima automatik, amaran stok.
startScheduler();
