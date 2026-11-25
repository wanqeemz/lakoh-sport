import { API_URL } from "@/lib/config";
import type { ProductSizeChart } from "@/lib/types/product";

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

// FREE = one size fits all (socks, accessories).
export const PRODUCT_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "FREE"] as const;
export type ProductSize = (typeof PRODUCT_SIZES)[number];
export const sizeLabel = (size: string) => (size === "FREE" ? "Free size" : size);

export const PRODUCT_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name-asc", label: "Name: A to Z" },
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number]["value"];

export type Product = {
  id: number;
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
  createdAt: string;
  updatedAt: string;

  variants: {
    id: number;
    productId: number;
    size: ProductSize;
    stock: number;
    createdAt: string;
    updatedAt: string;
  }[];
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

export const totalStock = (product: Pick<Product, "variants">) => product.variants.reduce((sum, variant) => sum + variant.stock, 0);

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

/** A product's pictures in gallery order (older products only have `image`). */
export function productImages(product: { image: string | null; images?: string[] | null }) {
  return product.images?.length ? product.images : product.image ? [product.image] : [];
}
