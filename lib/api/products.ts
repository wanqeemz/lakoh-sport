import { API_URL } from "@/lib/config";

export type Product = {
  id: number;
  name: string;
  price: string;
  image: string | null;
  createdAt: string;
  updatedAt: string;

  variants: {
    id: number;
    productId: number;
    size: "XS" | "S" | "M" | "L" | "XL" | "XXL";
    stock: number;
    createdAt: string;
    updatedAt: string;
  }[];
};

export async function getProducts() {
  const response = await fetch(
    `${API_URL}/api/products`,
    {
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || "Failed to fetch products"
    );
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