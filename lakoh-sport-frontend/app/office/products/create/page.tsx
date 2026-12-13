// Halaman lama tambah produk: terus dihantar ke senarai produk (tambah melalui butang "Add Product").
import { redirect } from "next/navigation";

// Keep this route so old links and bookmarks still work.
export default function CreateProductPage() {
  redirect("/office/products");
}
