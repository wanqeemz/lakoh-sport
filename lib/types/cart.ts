// Jenis data (TypeScript) untuk item TROLI: produk biasa, jersi custom dan pesanan pasukan.
import type { JerseyPlayer } from "@/lib/custom-jersey";
import type { JerseyDesign } from "@/lib/jersey-design";
import type { TeamArtworkItem } from "@/lib/team-order";

export type JerseySize =
  | "XS"
  | "S"
  | "M"
  | "L"
  | "XL"
  | "XXL"
  // Kids sizes (by age).
  | "4Y"
  | "6Y"
  | "8Y"
  | "10Y"
  | "12Y"
  | "14Y"
  // One size (socks, accessories). Shop products only.
  | "FREE"
  // Sizes the office added (3XL, 16Y …).
  | (string & {});

// Existing normal product
export type ProductCartItem = {
  type?: "PRODUCT";

  productId: number;
  name: string;
  image: string | null;
  price: number;
  size: JerseySize;
  /** Products with colours: the colour chosen (its name). */
  color?: string;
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
  /** Products with colours: one colour for the whole team. */
  color?: string;
  players: TeamOrderPlayer[];
  /** Older carts: the team logo only (now part of `artwork`). */
  logo?: { uploadId: number; url: string; name: string } | null;
  /** Artwork for places on the jersey (logo, sponsors, sleeves …), all optional. */
  artwork?: TeamArtworkItem[];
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