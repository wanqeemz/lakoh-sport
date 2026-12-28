// ROUTE ADMIN - DASHBOARD (/api/admin/dashboard): angka ringkasan untuk halaman utama Office.
import { Router } from "express";
import prisma from "../config/prisma";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { LOW_STOCK_LIMIT } from "../services/scheduler";
import { SOLD_ORDER } from "../services/sales-report";

export const adminDashboardRouter = Router();
// Semua staf yang log masuk boleh membuka dashboard, tetapi isinya berbeza ikut peranan (lihat di bawah).
adminDashboardRouter.use(authenticateAdmin);

// Senarai bulan untuk graf jualan di dashboard.
/**
 * FUNGSI: dashboardMonths
 * APA: Senarai 6 bulan terakhir (termasuk bulan ini) untuk graf jualan.
 * CARA: tambah 8 jam untuk masuk ke waktu Malaysia (UTC+8), kira awal dan akhir setiap bulan, kemudian tukar balik ke UTC
 *   untuk carian pangkalan data. Jadi "Disember" bermula pada 1 Dis 12:00 tengah malam waktu Malaysia.
 * OUTPUT: [{ label: "Dec 26", start, end }, ...].
 */
export function dashboardMonths(now = new Date()) {
  const local = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return Array.from({ length: 6 }, (_, index) => {
    const year = local.getUTCFullYear();
    const month = local.getUTCMonth() - 5 + index;
    const start = new Date(Date.UTC(year, month, 1) - 8 * 60 * 60 * 1000);
    const end = new Date(Date.UTC(year, month + 1, 1) - 8 * 60 * 60 * 1000);
    return { label: new Intl.DateTimeFormat("en-MY", { month: "short", year: "2-digit", timeZone: "Asia/Kuala_Lumpur" }).format(start), start, end };
  });
}

// GET: jumlah jualan, pesanan, tempahan dan perkara yang perlu diberi perhatian.
/**
 * ROUTE: GET /api/admin/dashboard
 * SEMUA STAF: inventori (bilangan produk, jumlah jersi custom dipesan, varian stok rendah iaitu 5 unit atau kurang).
 * SALES ADMIN: berhenti di sini, hanya inventori.
 * ADMIN SAHAJA: jumlah pesanan, pelanggan, hasil jualan (pesanan DIBAYAR dan tidak dibatalkan), pesanan belum dibayar, menunggu penghantaran,
 *   bilangan ikut status, 5 pesanan terbaru, dan jualan setiap bulan untuk graf.
 * Semua dikira dalam satu transaksi supaya angka konsisten antara satu sama lain.
 */
adminDashboardRouter.get("/", async (req: AdminAuthRequest, res) => {
  try {
    const months = dashboardMonths();
    const data = await prisma.$transaction(async tx => {
      const products = await tx.product.count();
      const customJerseysOrdered = (await tx.orderItem.aggregate({ where: { previewImageUrl: { not: null }, order: { status: { not: "CANCELLED" } } }, _sum: { quantity: true } }))._sum.quantity ?? 0;
      // Same rule as the low-stock alerts and the sales report: products hidden from the shop don't count.
      // Peraturan sama seperti amaran stok dan laporan jualan: produk yang disembunyikan tidak dikira.
      const lowStockWhere = { stock: { lte: LOW_STOCK_LIMIT }, product: { isActive: true } };
      const lowStockCount = await tx.productVariant.count({ where: lowStockWhere });
      const lowStock = await tx.productVariant.findMany({ where: lowStockWhere, select: { id: true, productId: true, color: true, size: true, stock: true, product: { select: { name: true } } }, orderBy: [{ stock: "asc" }, { id: "asc" }], take: 5 });
      const inventory = { products, customJerseysOrdered, lowStockCount, lowStock };
      if (req.adminRole === "SALES_ADMIN") return { role: "SALES_ADMIN" as const, inventory };
      if (req.adminRole !== "ADMIN") throw new Error("FORBIDDEN");
      const orders = await tx.order.count();
      const customers = await tx.customer.count();
      const paid = await tx.order.aggregate({ where: SOLD_ORDER, _sum: { total: true }, _count: true });
      const statusCounts = await tx.order.groupBy({ by: ["status"], _count: { _all: true } });
      const unpaid = await tx.order.count({ where: { paymentStatus: "UNPAID", status: { not: "CANCELLED" } } });
      const awaitingShipment = await tx.order.count({ where: { paymentStatus: "PAID", status: { not: "CANCELLED" }, shippingStatus: { in: ["NOT_SHIPPED", "READY_TO_SHIP"] } } });
      const recentOrders = await tx.order.findMany({ select: { id: true, orderNumber: true, total: true, status: true, paymentStatus: true, createdAt: true, customer: { select: { name: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 });
      const revenueTrend = [];
      for (const month of months) {
        const result = await tx.order.aggregate({ where: { ...SOLD_ORDER, createdAt: { gte: month.start, lt: month.end } }, _sum: { total: true } });
        revenueTrend.push({ label: month.label, total: result._sum.total?.toString() ?? "0" });
      }
      return { role: "ADMIN" as const, inventory, metrics: { orders, customers, revenue: paid._sum.total?.toString() ?? "0", paidOrders: paid._count, unpaid, awaitingShipment }, statusCounts: statusCounts.map(item => ({ status: item.status, count: item._count._all })), recentOrders, revenueTrend };
    }, { timeout: 15000 });
    return res.json({ success: true, data: { ...data, updatedAt: new Date().toISOString() } });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return res.status(403).json({ success: false, message: "Access denied" });
    return res.status(500).json({ success: false, message: "Unable to load dashboard data. Please try again." });
  }
});
