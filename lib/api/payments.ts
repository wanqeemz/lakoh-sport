// API BAYARAN untuk Office: senarai dan sahkan bayaran manual.
import { API_URL } from "@/lib/config";

export type PaymentStatus =
  | "UNPAID"
  | "PAID"
  | "FAILED"
  | "REFUNDED";

export interface PaymentRecord {
  id: number;
  orderId: number;
  provider: string;
  method?: string | null;
  amount: string | number;
  status: PaymentStatus;
  createdAt: string;
  paidAt: string | null;
  order?: {
    id: number;
    total?: string | number;
    paymentStatus?: PaymentStatus;
    customer?: {
      name?: string;
      email?: string;
    } | null;
  } | null;
}

interface PaymentListResponse {
  success: boolean;
  message?: string;
  data: PaymentRecord[];
}

interface PaymentActionResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

async function handlePaymentResponse<T>(
  response: Response
): Promise<T> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.message || "Payment request failed"
    );
  }

  return data as T;
}

/**
 * Retrieve all payment records.
 * Requires an authenticated admin token.
 */
// Senarai bayaran.
export async function getPayments(
  token: string
): Promise<PaymentListResponse> {
  const response = await fetch(
    `${API_URL}/api/payments`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  return handlePaymentResponse<PaymentListResponse>(
    response
  );
}

/**
 * Confirm a payment after verifying the bank transfer.
 * Requires an authenticated admin token.
 */
// Sahkan bayaran telah diterima.
export async function confirmPayment(
  token: string,
  paymentId: number
): Promise<PaymentActionResponse> {
  const response = await fetch(
    `${API_URL}/api/payments/${paymentId}/confirm`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return handlePaymentResponse<PaymentActionResponse>(
    response
  );
}