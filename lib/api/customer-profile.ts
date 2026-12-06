// API PROFIL PELANGGAN: nama, gambar profil, kata laluan dan log masuk dua langkah.
import { API_URL } from "@/lib/config";
export type CustomerProfile = { id: number; name: string; email: string; phone: string | null; avatarUrl: string | null; createdAt: string };
export class CustomerProfileError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("customerToken");
  if (!token) throw new CustomerProfileError("Please sign in to manage your profile.", 401);
  // Multipart bodies set their own Content-Type (with the boundary).
  const json = !(options.body instanceof FormData);
  const response = await fetch(`${API_URL}/api/customers/me${path}`, { ...options, cache: "no-store", headers: { ...(json ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}` } });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new CustomerProfileError(response.status === 401 ? "Your session has expired. Please sign in again." : result?.message || "Profile request failed", response.status);
  return result as T;
}
export const getCustomerProfile = (signal: AbortSignal) => request<{ data: CustomerProfile }>("", { signal });
export const updateCustomerName = (name: string) => request<{ data: CustomerProfile }>("", { method: "PATCH", body: JSON.stringify({ name }) });
export const changeCustomerPassword = (currentPassword: string, newPassword: string) => request<{ message: string }>("/password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });
export function uploadCustomerAvatar(file: File) {
  const body = new FormData();
  body.append("file", file);
  return request<{ data: CustomerProfile }>("/avatar", { method: "POST", body });
}
export const removeCustomerAvatar = () => request<{ data: CustomerProfile }>("/avatar", { method: "DELETE" });

/** Password, two-step sign-in (email code) and linked Google / Facebook. */
export type CustomerSecurity = { email: string; hasPassword: boolean; twoFactorEnabled: boolean; google: boolean; facebook: boolean };
export const getCustomerSecurity = () => request<{ data: CustomerSecurity }>("/security").then((result) => result.data);
export const setTwoFactor = (enabled: boolean, currentPassword: string) =>
  request<{ message: string; data: { twoFactorEnabled: boolean } }>("/two-factor", { method: "PUT", body: JSON.stringify({ enabled, currentPassword }) });
