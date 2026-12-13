// API CARTA SAIZ (ukuran cm) untuk jersi dan seluar.
import { API_URL } from "@/lib/config";

/** Shop size chart for one product category (jersey or pants). Values are in cm. */
export type SizeChartCategory = "JERSEY" | "PANTS";
export type SizeChart = {
  category: SizeChartCategory;
  columns: { key: string; label: string; letter: string; how: string }[];
  rows: { size: string; values: Record<string, number | null> }[];
  note: string;
  updatedAt: string | null;
};

export const hasSizeChart = (category: string): category is SizeChartCategory => category === "JERSEY" || category === "PANTS";

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong");
  return result.data as T;
}

let cached: Promise<SizeChart[]> | null = null;

/** Every shop size chart (cached for this page view). */
export function getSizeCharts(): Promise<SizeChart[]> {
  cached ??= fetch(`${API_URL}/api/size-charts`, { cache: "no-store" })
    .then((response) => read<SizeChart[]>(response))
    .catch((error) => {
      cached = null;
      throw error;
    });
  return cached;
}

// --- Office ---------------------------------------------------------------
function adminHeaders() {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin session not found. Please log in again.");
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

export async function getAdminSizeCharts(): Promise<SizeChart[]> {
  return read(await fetch(`${API_URL}/api/admin/size-charts`, { headers: adminHeaders(), cache: "no-store" }));
}

export async function saveSizeChart(category: SizeChartCategory, input: { rows: SizeChart["rows"]; note: string }): Promise<SizeChart> {
  return read(
    await fetch(`${API_URL}/api/admin/size-charts/${category}`, {
      method: "PUT",
      headers: adminHeaders(),
      body: JSON.stringify(input),
    })
  );
}
