// API OFFICE - DASHBOARD: angka ringkasan untuk halaman utama Office.
import { API_URL } from "@/lib/config";
import type { OrderStatus, PaymentStatus } from "@/lib/api/admin-orders";
type Inventory = { products: number; customJerseysOrdered: number; lowStockCount: number; lowStock: { id: number; productId: number; color?: string; size: string; stock: number; product: { name: string } }[] };
type Base = { inventory: Inventory; updatedAt: string };
export type DashboardData = Base & ({ role: "SALES_ADMIN" } | { role: "ADMIN"; metrics: { orders: number; customers: number; revenue: string; paidOrders: number; unpaid: number; awaitingShipment: number }; statusCounts: { status: OrderStatus; count: number }[]; revenueTrend: { label: string; total: string }[]; recentOrders: { id: number; orderNumber: string; total: string; status: OrderStatus; paymentStatus: PaymentStatus; createdAt: string; customer: { name: string } }[] });
export async function getAdminDashboard(signal: AbortSignal): Promise<DashboardData> {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Please sign in again to view the dashboard.");
  const response = await fetch(`${API_URL}/api/admin/dashboard`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success || !result.data) throw new Error(result?.message || "Unable to load dashboard data");
  return result.data;
}
