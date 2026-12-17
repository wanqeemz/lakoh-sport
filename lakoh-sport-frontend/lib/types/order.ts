// Jenis data (TypeScript) untuk PESANAN dan item pesanan.
import type { ProductionStage, StageHistory } from "@/lib/production";

import type { TemplateDesign } from "@/lib/jersey-design";
import type { ProductColor } from "@/lib/types/product";

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED";

export type OrderItem = {
  id: number;
  orderId: number;
  productId: number | null;
  jerseyTemplateId: number | null;

  quantity: number;
  size: string;
  /** Shop product colour chosen (null = no colour). */
  color?: string | null;
  price: string;

  itemName: string | null;
  jerseyColor: string | null;
  playerName: string | null;
  playerNumber: string | null;

  product: {
    id: number;
    name: string;
    image: string | null;
    /** The product's colours, each with its own pictures. */
    colors?: ProductColor[] | null;
  } | null;

  // Old template-based custom jerseys (orders placed before customer uploads)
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
  // Custom jersey fabric, copied when ordered.
  fabricName?: string | null;
  fabricSurcharge?: string | number | null;
  // Team order of a shop jersey (players are in `players`).
  teamLogoUrl?: string | null;
  teamLogoName?: string | null;
  itemNotes?: string | null;
};

export type OrderItemPlayer = {
  id: number;
  name: string;
  number: string;
  size: string;
};

/** Saved custom jersey design: v2 = template designer, v1 = older fixed-zone designer. */
export type CustomJerseyDesign = TemplateDesign | CustomJerseyDesignV1;

export type CustomJerseyDesignV1 = {
  version: 1;
  baseColor: string;
  textColor?: string | null;
  placements: {
    zone: string;
    uploadId: number;
    fileUrl: string;
    originalName: string;
    width: number;
    height: number;
    scale: number;
    offsetX: number;
    offsetY: number;
  }[];
};

export type Order = {
  id: number;
  orderNumber: string;
  customerId: number;
  status: OrderStatus;
  total: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  statusHistory: OrderStatusHistory[];
  // Custom jersey flow (null until a custom order is paid, and for shop-only orders).
  productionStage?: ProductionStage | null;
  productionNote?: string | null;
  stageHistory?: StageHistory[];

  // Shipping information
  shippingStatus:
    | "NOT_SHIPPED"
    | "READY_TO_SHIP"
    | "SHIPPED"
    | "DELIVERED";
  courierName: string | null;
  trackingNumber: string | null;
  readyToShipAt?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  paymentStatus: "UNPAID" | "PAID" | "FAILED" | "REFUNDED";
  /** Issued automatically once the order is paid. */
  invoice?: { number: string; issuedAt: string } | null;

  // Delivery charge (included in total; 0 for orders placed before delivery charges)
  shippingFee?: string;
  // Promo code used and the money it took off the items (total already includes it).
  promoCode?: string | null;
  discount?: string;
  shippingZone?: "WEST" | "EAST" | null;
  shippingWeight?: number | null;

  // Delivery (orders placed before these existed may have nulls)
  shippingName?: string | null;
  shippingPhone?: string | null;
  shippingAddress?: string | null;
  shippingPostcode?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  orderNotes?: string | null;
};

export type MyOrdersResponse = {
  success: true;
  data: Order[];
};

export type OrderStatusHistory = {
  id: number;
  orderId: number;
  status: OrderStatus;
  createdAt: string;
};
