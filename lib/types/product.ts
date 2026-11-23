export type ProductVariant = {
  id: number;
  productId: number;
  size: "XS" | "S" | "M" | "L" | "XL" | "XXL";
  stock: number;
  createdAt: string;
  updatedAt: string;
};

export type Product = {
  id: number;
  name: string;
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
  price: number;
  image?: string;
};