// API JENIS KAIN jersi custom (untuk pelanggan dan Office).
import { API_URL } from "@/lib/config";

/** A fabric for custom jerseys. The surcharge (RM) is added to the price of every jersey made in it. */
export type JerseyFabric = {
  id: number;
  code: string;
  name: string;
  description: string;
  surcharge: number;
  isActive: boolean;
  sortOrder: number;
};

export type JerseyFabricInput = Omit<JerseyFabric, "id">;

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong");
  return result.data as T;
}

/** Fabrics on offer, in display order. */
// Senarai kain untuk pelanggan.
export async function getJerseyFabrics(signal?: AbortSignal): Promise<JerseyFabric[]> {
  return read(await fetch(`${API_URL}/api/jersey-fabrics`, { cache: "no-store", signal }));
}

// --- Office ---------------------------------------------------------------
function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin session not found. Please log in again.");
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// --- Fungsi Office: senarai, simpan dan padam kain ---
export async function getAdminFabrics(): Promise<JerseyFabric[]> {
  return read(await fetch(`${API_URL}/api/admin/jersey-fabrics`, { headers: adminHeaders(), cache: "no-store" }));
}

export async function saveAdminFabric(fabric: JerseyFabricInput, id?: number): Promise<JerseyFabric> {
  return read(
    await fetch(`${API_URL}/api/admin/jersey-fabrics${id ? `/${id}` : ""}`, {
      method: id ? "PUT" : "POST",
      headers: adminHeaders(),
      body: JSON.stringify(fabric),
    })
  );
}

export async function deleteAdminFabric(id: number): Promise<void> {
  await read(await fetch(`${API_URL}/api/admin/jersey-fabrics/${id}`, { method: "DELETE", headers: adminHeaders() }));
}

export const surchargeLabel = (surcharge: number) => (surcharge > 0 ? `+RM ${surcharge.toFixed(2)} / jersey` : "Included");
