// API OFFICE - PELANGGAN: senarai, butiran dan kemas kini pelanggan.
import { API_URL } from "@/lib/config";
import type { OrderStatus, PaymentStatus } from "@/lib/api/admin-orders";

export type CustomerProfile = { id: number; name: string; email: string; phone: string | null; createdAt: string; updatedAt: string };
export type CustomerSummary = CustomerProfile & { _count: { orders: number } };
export type CustomerOrder = { id: number; orderNumber: string; total: string | number; status: OrderStatus; paymentStatus: PaymentStatus; createdAt: string };
export type CustomerDetail = CustomerProfile & { orders: CustomerOrder[]; orderCount: number; paidTotal: string | number };
export type Pagination = { page: number; pageSize: number; total: number; totalPages: number };

// Fungsi asas untuk memanggil API admin dengan token.
async function request<T>(token: string, path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}/api/admin/customers${path}`, {
    ...options, cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(response.status === 401 ? "Your admin session has expired. Please sign in again." : result?.message || "Customer request failed");
  return result as T;
}
export function getAdminCustomers(token: string, page: number, search: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), pageSize: "10", search });
  return request<{ data: CustomerSummary[]; pagination: Pagination }>(token, `?${query}`, { signal });
}
export function getAdminCustomer(token: string, id: number, page: number, signal?: AbortSignal) {
  return request<{ data: CustomerDetail; pagination: Pagination }>(token, `/${id}?page=${page}&pageSize=10`, { signal });
}
export function updateAdminCustomer(token: string, id: number, data: Pick<CustomerProfile, "name" | "email" | "phone">) {
  return request<{ data: CustomerProfile; message: string }>(token, `/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}
export function adminCustomerToken() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin token not found. Please sign in again.");
  return token;
}
