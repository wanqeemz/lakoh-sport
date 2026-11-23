
import { API_URL } from "@/lib/config";

export type DummyPaymentResponse = {
  success: boolean;
  message: string;
  data: {
    paymentId: number;
    orderId: number;
    provider: string;
    amount: string;
    status: "PAID";
    paidAt: string;
  };
};

export async function payWithDummyFpx(
  token: string,
  orderId: number
): Promise<DummyPaymentResponse> {
  const response = await fetch(
    `${API_URL}/api/orders/${orderId}/payments/dummy`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message ?? "Failed to process payment"
    );
  }

  return result as DummyPaymentResponse;
}
