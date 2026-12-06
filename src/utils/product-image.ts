// Fungsi bantuan untuk fail GAMBAR PRODUK dalam folder uploads/products.
import path from "path";
import { unlink } from "node:fs/promises";

// Dapatkan laluan penuh fail gambar dari URL yang disimpan.
export function getProductImagePath(
  image?: string | null
) {
  if (!image) {
    return null;
  }

  const prefix = "/uploads/products/";

  if (!image.startsWith(prefix)) {
    return null;
  }

  const filename = path.basename(image);

  return path.join(
    process.cwd(),
    "uploads",
    "products",
    filename
  );
}

// Padam fail gambar produk dari cakera (abaikan jika fail sudah tiada).
export async function deleteProductImage(
  image?: string | null
) {
  const filePath = getProductImagePath(image);

  if (!filePath) {
    return;
  }

  try {
    await unlink(filePath);
  } catch (error: any) {
    // File already doesn't exist — nothing to do
    if (error.code === "ENOENT") {
      return;
    }

    console.error("Failed to delete product image:", error);
  }
}