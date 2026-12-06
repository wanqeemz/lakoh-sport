// PANGGILAN API PRODUK untuk Office (senarai, tambah, kemas kini, padam, muat naik gambar).
import { ApiError } from "./api-error";
import { API_URL } from "@/lib/config";

import type {
  ProductListResponse,
  ProductResponse,
  DeleteProductResponse,
  UploadProductImageResponse,
  ProductInput
} from "@/lib/types/product";

// Baca respons dari backend; jika gagal, lempar ApiError dengan mesej dari server.
async function handleResponse<T>(response: Response): Promise<T> {

  // const data = await response.json();
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      // data.message || "Something went wrong",
      data?.message || "Something went wrong",
      response.status,
      data
    );
  }

  return data as T;
}

type HealthResponse = {
  message: string;
};

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/api/health`);
  return handleResponse<HealthResponse>(response);
}

// Dapatkan senarai produk (dengan carian dan halaman).
export async function getProducts({
  search = "",
  page = 1,
  limit = 10,
}: {
  search?: string;
  page?: number;
  limit?: number;
} = {}): Promise<ProductListResponse> {

  const params = new URLSearchParams();

  if (search.trim()) {
    params.set("search", search.trim());
  }

  params.set("page", String(page));
  params.set("limit", String(limit));
  // The office list shows hidden products too (the shop never does).
  params.set("includeHidden", "1");

  const response = await fetch(
    `${API_URL}/api/products?${params.toString()}`
  );

  // return handleResponse(response);
  return handleResponse<ProductListResponse>(response);
}


// Tambah produk baru (perlu token admin).
export async function createProduct(
  data: ProductInput
): Promise<ProductResponse> {
  const token = localStorage.getItem("adminToken");

  if (!token) {
    throw new Error("Admin session not found. Please log in again.");
  }

  const response = await fetch(`${API_URL}/api/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });

  return handleResponse<ProductResponse>(response);
}


// Kemas kini produk.
export async function updateProduct(
  id: number,
  data: ProductInput
): Promise<ProductResponse> {
  const token = localStorage.getItem("adminToken");

  if (!token) {
    throw new Error("Admin session not found. Please log in again.");
  }
  const response = await fetch(`${API_URL}/api/products/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });

  // return handleResponse(response);
  return handleResponse<ProductResponse>(response);
}

// export async function deleteProduct(id: number) {
// Padam produk (atau disembunyikan jika sudah ada pesanan).
export async function deleteProduct(id: number): Promise<DeleteProductResponse> {

  const token = localStorage.getItem("adminToken");

if (!token) {
  throw new Error("Admin session not found. Please log in again.");
}

  const response = await fetch(`${API_URL}/api/products/${id}`, {
    method: "DELETE",
    headers: {
    Authorization: `Bearer ${token}`,
  },
  });

  // return handleResponse(response);
  return handleResponse<DeleteProductResponse>(response);
}

// export async function uploadProductImage(file: File) {
// Muat naik gambar produk.
export async function uploadProductImage(file: File): Promise<UploadProductImageResponse> {

  const formData = new FormData();

  const token = localStorage.getItem("adminToken");

if (!token) {
  throw new Error("Admin session not found. Please log in again.");
}

  formData.append("image", file);

  const response = await fetch(
    `${API_URL}/api/products/upload-image`,
    {
      method: "POST",
      body: formData,
      headers: {
  Authorization: `Bearer ${token}`,
},
    }
  );

  // return handleResponse(response);
  return handleResponse<UploadProductImageResponse>(response);
}
/** Office: upload one gallery photo or video (MP4 / MOV / WebM up to 50 MB). */
// Muat naik gambar/video galeri produk.
export async function uploadProductMedia(file: File): Promise<{ success: true; data: { url: string; kind: "image" | "video" } }> {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin session not found. Please log in again.");
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch(`${API_URL}/api/products/upload-media`, { method: "POST", body: formData, headers: { Authorization: `Bearer ${token}` } });
  return handleResponse(response);
}
