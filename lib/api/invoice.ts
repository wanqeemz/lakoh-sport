// Muat turun INVOIS PDF untuk pelanggan atau admin.
import { API_URL } from "@/lib/config";

/**
 * Download an order's invoice (PDF). The customer gets their own orders';
 * the office gets any order's. Issued automatically once the order is paid.
 */
export async function downloadInvoice(orderId: number, as: "customer" | "admin", fallbackName = "invoice") {
  const token = localStorage.getItem(as === "admin" ? "adminToken" : "customerToken");
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const path = as === "admin" ? `/api/admin/orders/${orderId}/invoice` : `/api/orders/${orderId}/invoice`;
  const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || "Unable to download the invoice.");
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? `${fallbackName}.pdf`;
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
