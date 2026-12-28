// API PESANAN PELANGGAN: buat pesanan, senarai, butiran, batal dan ubah reka bentuk jersi.
import { API_URL } from "@/lib/config";
import type { designForRequest } from "@/lib/jersey-design";
import type { Order } from "@/lib/types/order";

export class OrderApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "OrderApiError";
  }
}

// FUNGSI: readOrderResponse - baca jawapan API pesanan; jika gagal, baling OrderApiError bersama mesej server dan kod status.
async function readOrderResponse(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status === 401
      ? "Your session has expired. Please sign in again."
      : data?.message || `Order request failed (HTTP ${response.status}). Please try again.`;
    throw new OrderApiError(message, response.status);
  }
  if (!data || data.success === false) {
    throw new OrderApiError(data?.message || "The server returned an invalid order response.", response.status);
  }
  return data;
}

export type CreateOrderItem =
  | {
      type?: "PRODUCT";
      productId: number;
      quantity: number;
      size: string;
      color?: string;
      playerName?: string;
      playerNumber?: string;
    }
  | {
      type: "TEAM_ORDER";
      productId: number;
      color?: string;
      players: { name: string; number: string; size: string }[];
      logoUploadId?: number;
      artwork?: { placement: string; uploadId: number; note?: string }[];
      notes?: string;
    }
  | {
      type: "CUSTOM_JERSEY";
      design: ReturnType<typeof designForRequest>;
      previewUploadId: number;
      players: { name: string; number: string; size: string }[];
    };


// Senarai pesanan milik pelanggan.
// FUNGSI: getMyOrders - GET /api/orders: satu halaman pesanan pelanggan.
export async function getMyOrders(
  token: string,
  page = 1,
  pageSize = 10
) {
  const response = await fetch(
    `${API_URL}/api/orders?page=${page}&pageSize=${pageSize}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return readOrderResponse(response);
}

/** Every order of the signed-in customer, newest first (reads all pages). */
// FUNGSI: getAllMyOrders - ambil SEMUA halaman pesanan pelanggan (untuk My Orders dengan tab status).
export async function getAllMyOrders(token: string): Promise<Order[]> {
  const pageSize = 100;
  const orders: Order[] = [];
  for (let page = 1; page <= 50; page++) {
    const result = await getMyOrders(token, page, pageSize);
    orders.push(...((result.data ?? []) as Order[]));
    const totalPages = result.pagination?.totalPages ?? 1;
    if (page >= totalPages) break;
  }
  return orders;
}

export type CreateOrderShipping = {
  name: string;
  phone: string;
  notes?: string;
  address: string;
  postcode: string;
  city: string;
  state: string;
};

// Hantar pesanan baru ke backend.
/**
 * FUNGSI: createOrder - POST /api/orders: hantar barang troli, alamat dan kod promo untuk mencipta pesanan.
 * Harga dikira semula oleh server; frontend hanya menghantar apa yang dipilih pelanggan.
 */
export async function createOrder(
  token: string,
  items: CreateOrderItem[],
  shipping: CreateOrderShipping,
  promoCode?: string
) {
  const response = await fetch(`${API_URL}/api/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items,
      shipping,
      ...(promoCode ? { promoCode } : {}),
    }),
  });

  return readOrderResponse(response);
}

// Butiran satu pesanan.
// FUNGSI: getMyOrder - GET /api/orders/:id: butiran satu pesanan.
export async function getMyOrder(
  token: string,
  orderId: number
) {
  const response = await fetch(
    `${API_URL}/api/orders/${orderId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to fetch order"
    );
  }

  return data;
}


// Batalkan pesanan.
// FUNGSI: cancelMyOrder - PATCH /api/orders/:id/cancel: pelanggan batalkan pesanan yang belum dibayar.
export async function cancelMyOrder(
  token: string,
  orderId: number
) {
  const response = await fetch(
    `${API_URL}/api/orders/${orderId}/cancel`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to cancel order"
    );
  }

  return data;
}


export type CustomJerseyDesignUpdate = Omit<Extract<CreateOrderItem, { type: "CUSTOM_JERSEY" }>, "type">;

/** Customer edits a custom jersey after ordering (allowed until the order is PROCESSING). */
// Ubah reka bentuk jersi custom selepas membuat pesanan.
// FUNGSI: updateCustomJerseyDesign - PATCH reka bentuk jersi custom dalam pesanan (sebelum pengeluaran).
export async function updateCustomJerseyDesign(
  token: string,
  orderId: number,
  itemId: number,
  design: CustomJerseyDesignUpdate
) {
  const response = await fetch(`${API_URL}/api/orders/${orderId}/items/${itemId}/custom-design`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(design),
  });

  return readOrderResponse(response);
}
