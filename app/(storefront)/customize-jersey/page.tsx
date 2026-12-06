// Halaman lama: terus dihantar ke designer jersi baru.
import { redirect } from "next/navigation";

// Admin jersey templates were removed; customers now design their own jersey.
// Keep this route so old links and bookmarks still work.
export default function CustomizeJerseyPage() {
  redirect("/jersey-designer");
}
