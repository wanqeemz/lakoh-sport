import { API_URL } from "@/lib/config";

export async function startBillplzPayment(token: string, orderId: number) {
  const response = await fetch(`${API_URL}/api/orders/${orderId}/payments/billplz`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success || typeof result?.data?.paymentUrl !== "string") {
    throw new Error(result?.message || "Unable to start Billplz payment.");
  }
  const url = new URL(result.data.paymentUrl);
  if (url.origin !== "https://www.billplz-sandbox.com" || !/^\/bills\/[\w-]+$/.test(url.pathname)) {
    throw new Error("Invalid Billplz payment URL.");
  }
  return url.href;
}

export async function verifyBillplzPayment(
  token: string,
  orderId: number
) {
  const response = await fetch(
    `${API_URL}/api/orders/${orderId}/payments/billplz/verify`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    throw new Error(
      result?.message || "Unable to verify Billplz payment."
    );
  }

  return result.data as {
    orderId: number;
    paymentStatus: "PAID" | "UNPAID";
  };
}
