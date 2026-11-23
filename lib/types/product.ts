export type ProductVariant = {
  id: number;
  productId: number;
  size: "XS" | "S" | "M" | "L" | "XL" | "XXL" | "FREE";
  stock: number;
  createdAt: string;
  updatedAt: string;
};

export type Product = {
  id: number;
  name: string;
  category: "JERSEY" | "PANTS" | "SOCKS" | "ACCESSORY";
  description: string | null;
  price: string;
  image: string | null;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
};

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
  variants: { size: ProductVariant["size"]; stock: number }[];
};