// Peralihan status pesanan yang dibenarkan (contoh: PENDING boleh jadi CONFIRMED atau CANCELLED).
import { OrderStatus } from "../generated/prisma/client";

// Untuk setiap status, senarai status seterusnya yang dibenarkan.
const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [
    OrderStatus.CONFIRMED,
    OrderStatus.CANCELLED,
  ],

  CONFIRMED: [
    OrderStatus.PROCESSING,
    OrderStatus.CANCELLED,
  ],

  // COMPLETED tidak boleh ditetapkan terus oleh staf: pesanan selesai hanya selepas dibayar, dihantar dan
  // disahkan diterima (pelanggan tekan "Order received", atau automatik). Lihat services/order-received.ts.
  PROCESSING: [],

  COMPLETED: [],

  CANCELLED: [],
};

// Pulangkan true jika status boleh ditukar dari currentStatus ke newStatus.
export function canUpdateOrderStatus(
  currentStatus: OrderStatus,
  newStatus: OrderStatus
) {
  return allowedTransitions[currentStatus].includes(newStatus);
}