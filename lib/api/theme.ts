// API TEMA: baca dan simpan pilihan tema terang/gelap akaun.
import { API_URL } from "@/lib/config";
import { isTheme, type Theme, type ThemeScope } from "@/lib/theme";

/** The signed-in customer's or admin's own theme, saved on their account. */

const ENDPOINT: Record<ThemeScope, string> = {
  customer: "/api/customers/me/theme",
  admin: "/api/admin/me/theme",
};
const TOKEN_KEY: Record<ThemeScope, string> = { customer: "customerToken", admin: "adminToken" };

function token(scope: ThemeScope) {
  try {
    return localStorage.getItem(TOKEN_KEY[scope]);
  } catch {
    return null;
  }
}

/** The account's saved theme, or null when signed out or it can't be loaded. */
export async function fetchAccountTheme(scope: ThemeScope, signal?: AbortSignal): Promise<Theme | null> {
  const auth = token(scope);
  if (!auth) return null;
  const response = await fetch(`${API_URL}${ENDPOINT[scope]}`, {
    headers: { Authorization: `Bearer ${auth}` },
    cache: "no-store",
    signal,
  });
  const result = await response.json().catch(() => null);
  const theme = result?.data?.theme;
  return response.ok && isTheme(theme) ? theme : null;
}

export async function saveAccountTheme(scope: ThemeScope, theme: Theme): Promise<void> {
  const auth = token(scope);
  if (!auth) return;
  const response = await fetch(`${API_URL}${ENDPOINT[scope]}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` },
    body: JSON.stringify({ theme }),
  });
  if (!response.ok) throw new Error("Unable to save your theme");
}
