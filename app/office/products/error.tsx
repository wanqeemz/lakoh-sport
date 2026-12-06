"use client";
// Paparan ralat jika halaman produk Office gagal dimuat.

import { Button } from "@/components/ui/button";

type ProductsErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ProductsError({
  error,
  reset,
}: ProductsErrorProps) {
  console.error(error);

  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center gap-4">
      <div className="text-center">
        <h2 className="text-lg font-semibold">
          Something went wrong
        </h2>

        <p className="mt-1 text-sm text-muted-foreground">
          We couldn&apos;t load the products.
        </p>
      </div>

      <Button onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}