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