import { OrderStatus } from "../generated/prisma/client";

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [
    OrderStatus.CONFIRMED,
    OrderStatus.CANCELLED,
  ],

  CONFIRMED: [
    OrderStatus.PROCESSING,
    OrderStatus.CANCELLED,
  ],

  PROCESSING: [
    OrderStatus.COMPLETED,
  ],

  COMPLETED: [],

  CANCELLED: [],
};

export function canUpdateOrderStatus(
  currentStatus: OrderStatus,
  newStatus: OrderStatus
) {
  return allowedTransitions[currentStatus].includes(newStatus);
}