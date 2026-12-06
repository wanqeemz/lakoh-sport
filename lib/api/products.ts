// API PRODUK untuk kedai serta senarai kategori, saiz dan fungsi bantuan produk.
import { API_URL } from "@/lib/config";
import type { ProductColor, ProductSizeChart } from "@/lib/types/product";

export type { ProductColor };

export const PRODUCT_CATEGORIES = ["JERSEY", "PANTS", "SOCKS", "ACCESSORY"] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  JERSEY: "Jerseys",
  PANTS: "Pants",
  SOCKS: "Socks",
  ACCESSORY: "Accessories",
};
/** Singular, for a product's own label ("Jersey", "Pants", ...). */
export const CATEGORY_LABEL_ONE: Record<ProductCategory, string> = {
  JERSEY: "Jersey",
  PANTS: "Pants",
  SOCKS: "Socks",
  ACCESSORY: "Accessory",
};

// Built-in adult and kids sizes (kids by age: 4Y = about 4 years old); the office
// can add more (e.g. 3XL, 16Y) in Settings › Product sizes. FREE = one size fits all.
export const ADULT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const KIDS_SIZES = ["4Y", "6Y", "8Y", "10Y", "12Y", "14Y"] as const;
export const PRODUCT_SIZES = [...ADULT_SIZES, ...KIDS_SIZES, "FREE"] as const;
export type ProductSize = string;
export const sizeLabel = (size: string) => (size === "FREE" ? "Free size" : size);
/** Kids sizes are ages: 4Y, 8Y, 16Y … */
export const isKidsSize = (size: string) => /^\d{1,2}Y$/.test(size);
/** "Kids 8Y" for a kids size, the plain size otherwise (cart, orders, messages). */
export const sizeName = (size: string) => (isKidsSize(size) ? `Kids ${size}` : sizeLabel(size));

const ADULT_RANK: Record<string, number> = { XXS: 5, XS: 10, S: 20, M: 30, L: 40, XL: 50, XXL: 60, XXXL: 70 };
/** Sort key (same as the backend): adult small → big (… XL, 2XL, 3XL …), kids by age, free size, others last. */
// Susunan saiz: dewasa kecil -> besar, kemudian kanak-kanak.
export function sizeRank(size: string): number {
  if (size === "FREE") return 100000;
  const kids = /^(\d{1,2})Y$/.exec(size);
  if (kids) return 10000 + Number(kids[1]);
  if (ADULT_RANK[size] !== undefined) return ADULT_RANK[size];
  const plus = /^(\d)XL$/.exec(size);
  if (plus) return 40 + Number(plus[1]) * 10;
  return 5000;
}
export const compareSizes = (a: string, b: string) => sizeRank(a) - sizeRank(b) || a.localeCompare(b);
/** Sizes in shop order: adult (XS → XXL → 3XL …), kids (4Y → 14Y …), then free size. */
export const sortSizes = <T extends { size: string }>(list: T[]) => [...list].sort((a, b) => compareSizes(a.size, b.size));
/** "S · M · L · Kids 6Y · 8Y" style summary of sizes (each size once, even when several colours have it). */
export function sizeSummary(sizes: string[], separator = " · ") {
  const sorted = sortSizes([...new Set(sizes)].map((size) => ({ size }))).map((item) => item.size);
  const adult = sorted.filter((size) => !isKidsSize(size)).map(sizeLabel);
  const kids = sorted.filter(isKidsSize);
  return [...adult, ...(kids.length ? [`Kids ${kids.join(separator)}`] : [])].join(separator);
}

export const PRODUCT_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name-asc", label: "Name: A to Z" },
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number]["value"];

export type Product = {
  id: number;
  /** The store's own product code (optional; shown when set). */
  code?: string | null;
  name: string;
  category: ProductCategory;
  description: string | null;
  price: string;
  image: string | null;
  /** Every picture in gallery order (first = main); older products only have `image`. */
  images?: string[] | null;
  /** Shown in the shop (false = hidden by the office). */
  isActive?: boolean;
  /** Own size chart (jersey / pants); null = the standard chart for the category. */
  sizeChart?: ProductSizeChart | null;
  /** Colours; null / [] = none. Each variant names its colour ("" = none). */
  colors?: ProductColor[] | null;
  createdAt: string;
  updatedAt: string;

  variants: {
    id: number;
    productId: number;
    color: string;
    size: ProductSize;
    stock: number;
    createdAt: string;
    updatedAt: string;
  }[];
  /** Product page: buyers' rating (only on GET /api/products/:id). */
  reviewSummary?: { average: number | null; count: number };
};

export type ProductQuery = {
  search?: string;
  category?: ProductCategory;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: ProductSort;
  page?: number;
  limit?: number;
};

export type ProductListResponse = {
  success: true;
  data: Product[];
  pagination: { page: number; limit: number; total: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
  facets: { categories: Record<ProductCategory, number>; priceRange: { min: number; max: number } };
};

// Jumlah stok semua varian.
export const totalStock = (product: Pick<Product, "variants">) => product.variants.reduce((sum, variant) => sum + variant.stock, 0);

// Dapatkan senarai produk (carian, kategori, harga, susunan, halaman).
export async function getProducts(query: ProductQuery = {}, init?: RequestInit): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.category) params.set("category", query.category);
  if (query.minPrice !== undefined) params.set("minPrice", String(query.minPrice));
  if (query.maxPrice !== undefined) params.set("maxPrice", String(query.maxPrice));
  if (query.inStock) params.set("inStock", "1");
  if (query.sort && query.sort !== "newest") params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();

  const response = await fetch(`${API_URL}/api/products${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
    ...init,
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch products");
  }

  return result;
}

// Dapatkan butiran satu produk.
export async function getProduct(id: number) {
  const response = await fetch(
    `${API_URL}/api/products/${id}`,
    {
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || "Failed to fetch product"
    );
  }

  return result;
}

/** A product's colours ([] = none). */
export const productColors = (product: { colors?: ProductColor[] | null }) => product.colors ?? [];

/** The sizes of one colour (all variants when the product has no colours). */
export const colorVariants = <T extends { color?: string }>(variants: T[], color: string | null) =>
  variants.filter((variant) => (variant.color ?? "") === (color ?? ""));

/** A product's pictures in gallery order (older products only have `image`). */
// Senarai gambar produk (gambar utama dahulu).
export function productImages(product: { image: string | null; images?: string[] | null }) {
  return product.images?.length ? product.images : product.image ? [product.image] : [];
}
