// Halaman lama Office: terus dihantar ke Customer Designs.
import { redirect } from "next/navigation";

// Admin jersey templates were removed; customers' jersey designs are under Customer Designs.
// Keep this route so old links and bookmarks still work.
export default function JerseysPage() {
  redirect("/office/designs");
}
