// API OFFICE - PESANAN: senarai, butiran, tukar status, langkah, pengeluaran dan penghantaran.
import type { CustomJerseyDesign, OrderItemPlayer } from "@/lib/types/order";

import { API_URL } from "@/lib/config";
import type { ProductionStage, StageHistory } from "@/lib/production";

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED";

export type PaymentStatus =
  | "UNPAID"
  | "PAID"
  | "FAILED"
  | "REFUNDED";


export type ShippingStatus =
  | "NOT_SHIPPED"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "DELIVERED";

export interface OrderShippingUpdate {
  shippingStatus: ShippingStatus;
  courierName?: string;
  trackingNumber?: string;
}

export interface AdminOrderItem {
  id: number;
  productId: number;
  quantity: number;
  size: string;
  /** Shop product colour chosen (null = no colour). */
  color?: string | null;
  playerName: string | null;
  playerNumber: string | null;
  price: string | number;
  product: {
    id: number;
    name: string;
    image: string | null;
    price: string | number;
  };
  jerseyTemplateId: number | null;

itemName: string | null;
jerseyColor: string | null;

jerseyTemplate?: {
  id: number;
  name: string;
  thumbnail: string | null;
} | null;

// Customer-designed jersey
previewImageUrl?: string | null;
customDesign?: CustomJerseyDesign | null;
players?: OrderItemPlayer[];
designVersion?: number;
designUpdatedAt?: string | null;
fabricName?: string | null;
fabricSurcharge?: string | number | null;
teamLogoUrl?: string | null;
teamLogoName?: string | null;
itemNotes?: string | null;
}

export interface AdminOrder {
  id: number;
  orderNumber: string;
  customerId: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: string | number;
  createdAt: string;
  updatedAt: string;
  customer: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
  };
  items: AdminOrderItem[];
  shippingStatus: ShippingStatus;
  courierName: string | null;
  trackingNumber: string | null;
  readyToShipAt?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  /** Issued automatically once the order is paid. */
  invoice?: { number: string; issuedAt: string } | null;
  shippingFee?: string;
  // Promo code used and the money it took off the items (total already includes it).
  promoCode?: string | null;
  discount?: string;
  shippingZone?: "WEST" | "EAST" | null;
  shippingWeight?: number | null;
  shippingName?: string | null;
  shippingPhone?: string | null;
  orderNotes?: string | null;
  shippingAddress?: string | null;
  shippingPostcode?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  productionStage?: ProductionStage | null;
  productionNote?: string | null;
  stageHistory?: StageHistory[];
  statusHistory?: { id: number; status: OrderStatus; createdAt: string }[];
}

export interface AdminOrderListResponse {
  success: boolean;
  data: AdminOrder[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

async function handleResponse<T>(
  response: Response
): Promise<T> {
  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success === false) {
    throw new Error(
      data?.message || "Order request failed"
    );
  }

  return data as T;
}

/**
 * Retrieve orders for the admin dashboard.
 */
// Senarai pesanan untuk Office (dengan tapisan dan halaman).
export async function getAdminOrders(
  token: string,
  page = 1,
  pageSize = 10,
  status?: OrderStatus
): Promise<AdminOrderListResponse> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  if (status) {
    params.set("status", status);
  }

  const response = await fetch(
    `${API_URL}/api/admin/orders?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  return handleResponse<AdminOrderListResponse>(
    response
  );
}

/**
 * Retrieve one order with customer and item details.
 */
// Butiran satu pesanan.
export async function getAdminOrder(
  token: string,
  orderId: number
): Promise<ApiResponse<AdminOrder>> {
  const response = await fetch(
    `${API_URL}/api/admin/orders/${orderId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  return handleResponse<ApiResponse<AdminOrder>>(
    response
  );
}

/**
 * Update order fulfilment status.
 */
// Tukar status pesanan.
export async function updateOrderStatus(
  token: string,
  orderId: number,
  status: OrderStatus
): Promise<ApiResponse<AdminOrder>> {
  const response = await fetch(
    `${API_URL}/api/admin/orders/${orderId}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    }
  );

  return handleResponse<ApiResponse<AdminOrder>>(
    response
  );
}


/**
 * Move an order along Pending → Confirmed → Processing → Ready to Ship →
 * Shipped → Delivered (order and shipping status together). Sending the
 * current step again only saves the courier / tracking number.
 */
// Gerakkan pesanan ke langkah seterusnya (Processing, Ready to Ship, Shipped ...).
export async function updateOrderProgress(
  token: string,
  orderId: number,
  change: { step: string; courierName?: string; trackingNumber?: string }
): Promise<ApiResponse<AdminOrder>> {
  const response = await fetch(`${API_URL}/api/admin/orders/${orderId}/progress`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(change),
  });
  return handleResponse<ApiResponse<AdminOrder>>(response);
}

/**
 * Move a paid custom jersey order to another design / production stage.
 * A revision request needs a note for the customer.
 */
// Kemas kini peringkat pengeluaran jersi custom.
export async function updateProductionStage(
  token: string,
  orderId: number,
  stage: ProductionStage,
  note?: string
): Promise<ApiResponse<AdminOrder>> {
  const response = await fetch(`${API_URL}/api/admin/orders/${orderId}/production`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ stage, note: note?.trim() || undefined }),
  });
  return handleResponse<ApiResponse<AdminOrder>>(response);
}

/**
 * Update order shipping information.
 */
// Kemas kini maklumat penghantaran (kurier, nombor tracking).
export async function updateOrderShipping(
  token: string,
  orderId: number,
  shipping: OrderShippingUpdate
): Promise<ApiResponse<AdminOrder>> {
  const response = await fetch(
    `${API_URL}/api/orders/${orderId}/shipping`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(shipping),
    }
  );

  return handleResponse<ApiResponse<AdminOrder>>(
    response
  );
}

