// HALAMAN 404: alamat yang tidak wujud.
import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found · Lakoh Sport" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-display text-6xl font-extrabold">404</p>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="text-sm text-muted-foreground">The page may have moved, or the address is wrong.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/" className={buttonVariants()}>Go to home</Link>
        <Link href="/products" className={buttonVariants({ variant: "outline" })}>Browse the shop</Link>
      </div>
    </main>
  );
}
