// Jenis data (TypeScript) untuk PRODUK, varian stok dan respons API produk.
export type ProductVariant = {
  id: number;
  productId: number;
  /** Colour name ("" = the product has no colours). */
  color: string;
  /** XS–XXL, kids ages (4Y …), sizes added by the office (3XL …) or FREE. */
  size: string;
  stock: number;
  createdAt: string;
  updatedAt: string;
};

export type Product = {
  id: number;
  /** The store's own product code (optional). */
  code?: string | null;
  name: string;
  category: "JERSEY" | "PANTS" | "SOCKS" | "ACCESSORY";
  description: string | null;
  price: string;
  image: string | null;
  /** Every picture in gallery order (first = main). */
  images?: string[] | null;
  /** Shown in the shop (false = hidden). */
  isActive?: boolean;
  /** This product's own size chart (jersey / pants, cm). Null = the standard chart for its category. */
  sizeChart?: ProductSizeChart | null;
  /** Colours (name typed by the office, swatch, own photos); null / [] = no colours. */
  colors?: ProductColor[] | null;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
};

/** A product colour: each has its own stock per size (variant.color = name). */
export type ProductColor = { name: string; hex: string; images: string[] };

/** Size chart values per size (cm by column key) and a note under the chart. */
export type ProductSizeChart = { rows: Record<string, Record<string, number | null>>; note: string };

export type ProductPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  search: string;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type ProductListResponse = {
  success: true;
  data: Product[];
  pagination: ProductPagination;
};

export type ProductResponse = {
  success: true;
  data: Product;
};

export type DeleteProductResponse = {
  success: true;
  message: string;
  // True when the product has orders, so it was hidden from the shop instead of deleted.
  hidden?: boolean;
};

export type UploadProductImageResponse = {
  success: true;
  data: {
    imageUrl: string;
  };
};

export type ProductInput = {
  name: string;
  category: Product["category"];
  description?: string | null;
  price: number;
  image?: string;
  images?: string[];
  isActive?: boolean;
  sizeChart?: { rows: { size: string; values: Record<string, number | null> }[]; note: string } | null;
  colors?: ProductColor[];
  variants: { color?: string; size: ProductVariant["size"]; stock: number }[];
};