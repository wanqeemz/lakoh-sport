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
    throw new Error(result.message || "Registration failed");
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
