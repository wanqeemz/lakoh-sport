import { API_URL } from "@/lib/config";

export async function registerCustomer(data: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  const response = await fetch(
    `${API_URL}/api/customers/register`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );

  const result = await response.json();

  if (!response.ok) {
    // Validation replies carry the real reason in errors[0] (e.g. which password rule failed).
    throw new Error(result.errors?.[0]?.message || result.message || "Registration failed");
  }

  return result;
}

export async function loginCustomer(data: {
  email: string;
  password: string;
}) {
  const response = await fetch(
    `${API_URL}/api/customers/login`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Login failed");
  }

  return result;
}


export async function getCustomerProfile(token: string) {
  const response = await fetch(`${API_URL}/api/customers/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch customer profile");
  }

  return result;
}

async function postAccount(path: string, body: unknown): Promise<string> {
  const response = await fetch(`${API_URL}/api/customers/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Something went wrong. Please try again.");
  return result.message as string;
}

/** Email a password reset link (the reply is the same whether or not the account exists). */
export const requestPasswordReset = (email: string) => postAccount("forgot-password", { email });

/** Set a new password with the token from the emailed link. */
export const resetPassword = (token: string, password: string) => postAccount("reset-password", { token, password });
