// API LOG MASUK ADMIN (Office).
import { API_URL } from "@/lib/config";

export interface AdminLoginInput {
  email: string;
  password: string;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  /** This admin's own office theme. */
  theme?: "light" | "dark" | "system";
}

interface AdminLoginResponse {
  success: boolean;
  message: string;
  data: {
    admin: AdminUser;
    token: string;
  };
}

// FUNGSI: postAccount - POST untuk lupa/reset kata laluan staf; pulangkan mesej server.
async function postAccount(path: string, body: unknown): Promise<string> {
  const response = await fetch(`${API_URL}/api/admin/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong. Please try again.");
  return result.message as string;
}

/** Email an office password reset link (same reply whether or not the account exists). */
export const requestAdminPasswordReset = (email: string) => postAccount("forgot-password", { email });

/** Set a new office password with the token from the emailed link. */
export const resetAdminPassword = (token: string, password: string) => postAccount("reset-password", { token, password });

// Hantar email dan kata laluan admin; terima token dan maklumat admin.
export async function loginAdmin(
  input: AdminLoginInput
): Promise<AdminLoginResponse> {
  const response = await fetch(`${API_URL}/api/admin/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    throw new Error(
      result?.message || "Unable to sign in. Please try again."
    );
  }

  return result as AdminLoginResponse;
}