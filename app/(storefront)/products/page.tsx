// HALAMAN KEDAI: senarai semua produk dengan tapisan dan carian.
import { Suspense } from "react";
import type { Metadata } from "next";

import { ShopView } from "@/components/shop/shop-view";

export const metadata: Metadata = {
  title: "Lakoh Sport",
  description: "Jerseys, pants, socks and accessories from Lakoh Sport.",
};

export default function ShopPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-96 w-full max-w-7xl animate-pulse px-4 py-8" />}>
      <ShopView />
    </Suspense>
  );
}
