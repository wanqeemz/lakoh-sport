// ROUTE ADMIN - DASHBOARD (/api/admin/dashboard): angka ringkasan untuk halaman utama Office.
import { Router } from "express";
import prisma from "../config/prisma";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";

export const adminDashboardRouter = Router();
adminDashboardRouter.use(authenticateAdmin);

// Senarai bulan untuk graf jualan di dashboard.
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
adminDashboardRouter.get("/", async (req: AdminAuthRequest, res) => {
  try {
    const months = dashboardMonths();
    const data = await prisma.$transaction(async tx => {
      const products = await tx.product.count();
      const customJerseysOrdered = (await tx.orderItem.aggregate({ where: { previewImageUrl: { not: null }, order: { status: { not: "CANCELLED" } } }, _sum: { quantity: true } }))._sum.quantity ?? 0;
      const lowStockCount = await tx.productVariant.count({ where: { stock: { lte: 5 } } });
      const lowStock = await tx.productVariant.findMany({ where: { stock: { lte: 5 } }, select: { id: true, productId: true, color: true, size: true, stock: true, product: { select: { name: true } } }, orderBy: [{ stock: "asc" }, { id: "asc" }], take: 5 });
      const inventory = { products, customJerseysOrdered, lowStockCount, lowStock };
      if (req.adminRole === "SALES_ADMIN") return { role: "SALES_ADMIN" as const, inventory };
      if (req.adminRole !== "ADMIN") throw new Error("FORBIDDEN");
      const orders = await tx.order.count();
      const customers = await tx.customer.count();
      const paid = await tx.order.aggregate({ where: { paymentStatus: "PAID" }, _sum: { total: true }, _count: true });
      const statusCounts = await tx.order.groupBy({ by: ["status"], _count: { _all: true } });
      const unpaid = await tx.order.count({ where: { paymentStatus: "UNPAID", status: { not: "CANCELLED" } } });
      const awaitingShipment = await tx.order.count({ where: { paymentStatus: "PAID", status: { not: "CANCELLED" }, shippingStatus: { in: ["NOT_SHIPPED", "READY_TO_SHIP"] } } });
      const recentOrders = await tx.order.findMany({ select: { id: true, orderNumber: true, total: true, status: true, paymentStatus: true, createdAt: true, customer: { select: { name: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 });
      const revenueTrend = [];
      for (const month of months) {
        const result = await tx.order.aggregate({ where: { paymentStatus: "PAID", createdAt: { gte: month.start, lt: month.end } }, _sum: { total: true } });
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
