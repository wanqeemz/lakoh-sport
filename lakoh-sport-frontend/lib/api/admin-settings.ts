// API OFFICE - TETAPAN: profil admin, kata laluan dan maklumat syarikat.
import { API_URL } from "@/lib/config";
export type AdminProfile = { id: number; name: string; email: string; role: "ADMIN" | "SALES_ADMIN"; createdAt: string };
/** `connections` is null for a Sales Admin (only Admins see the service setup). */
export type OfficeSettings = { profile: AdminProfile; connections: null | { stripe: { secretKeyConfigured: boolean; testMode: boolean; webhookConfigured: boolean; methods: string[] }; email: { hostConfigured: boolean; userConfigured: boolean; passwordConfigured: boolean } } };
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Please sign in again to manage settings.");
  const response = await fetch(`${API_URL}/api/admin/settings${path}`, { ...options, cache: "no-store", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Settings request failed");
  return result as T;
}
export const getOfficeSettings = (signal?: AbortSignal) => request<{ data: OfficeSettings }>("/", { signal });
export const updateOfficeProfile = (data: { name: string; email: string; currentPassword: string }) => request<{ data: AdminProfile }>("/profile", { method: "PATCH", body: JSON.stringify(data) });
export const changeOfficePassword = (data: { currentPassword: string; newPassword: string }) => request<{ message: string }>("/password", { method: "POST", body: JSON.stringify(data) });

/** The store's details printed on invoices. */
export type CompanyDetails = {
  name: string;
  registrationNumber: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  invoiceNote: string | null;
};
export const getCompanyDetails = () => request<{ data: CompanyDetails }>("/company");
export const saveCompanyDetails = (data: CompanyDetails) => request<{ data: CompanyDetails; message: string }>("/company", { method: "PUT", body: JSON.stringify(data) });

/** Staff accounts that can sign in to the Office. */
export const getStaffAccounts = () => request<{ data: AdminProfile[] }>("/staff");
export const addSalesAdmin = (data: { name: string; email: string; password: string; currentPassword: string }) =>
  request<{ data: AdminProfile; message: string }>("/staff", { method: "POST", body: JSON.stringify(data) });
export const removeStaffAccount = (id: number) => request<{ message: string }>(`/staff/${id}`, { method: "DELETE" });
