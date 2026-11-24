import type { JerseyPlayer } from "@/lib/custom-jersey";
import type { JerseyDesign } from "@/lib/jersey-design";

export type JerseySize =
  | "XS"
  | "S"
  | "M"
  | "L"
  | "XL"
  | "XXL"
  // One size (socks, accessories). Shop products only.
  | "FREE";

// Existing normal product
export type ProductCartItem = {
  type?: "PRODUCT";

  productId: number;
  name: string;
  image: string | null;
  price: number;
  size: JerseySize;
  quantity: number;
  stock: number;
};

// Customer-designed jersey (template design v2): one design shared by a list of players.
// Quantity = players.length; price comes from the bulk tier (see lib/custom-jersey.ts).
export type CustomJerseyCartItem = {
  type: "CUSTOM_JERSEY";

  // Unique ID for this specific cart entry
  cartItemId: string;

  name: string;
  // Captured 3D preview (front + back), served by the API
  image: string | null;
  previewUploadId: number;

  design: JerseyDesign;
  players: JerseyPlayer[];
  // Fabric chosen in the designer (its surcharge is added to each jersey's price).
  // The server uses the fabric's current surcharge when the order is placed.
  fabric?: { code: string; name: string; surcharge: number };
};

// Team (bulk) order of a shop jersey: one jersey per player, each with their
// own size, name and number; optional team logo and notes. Price = product price.
export type TeamOrderPlayer = { name: string; number: string; size: JerseySize };

export type TeamOrderCartItem = {
  type: "TEAM_ORDER";
  cartItemId: string;
  productId: number;
  name: string;
  image: string | null;
  price: number;
  players: TeamOrderPlayer[];
  logo?: { uploadId: number; url: string; name: string } | null;
  notes?: string;
};

// All item types share the same cart
export type CartItem =
  | ProductCartItem
  | CustomJerseyCartItem
  | TeamOrderCartItem;

/** Items that have their own cart id (custom jerseys and team orders). */
export function hasCartItemId(item: CartItem): item is CustomJerseyCartItem | TeamOrderCartItem {
  return item.type === "CUSTOM_JERSEY" || item.type === "TEAM_ORDER";
}

/** Number of jerseys / pieces in a cart line. */
export function cartPieces(item: CartItem) {
  return hasCartItemId(item) ? item.players.length : item.quantity;
}

export type Cart = {
  items: CartItem[];
};