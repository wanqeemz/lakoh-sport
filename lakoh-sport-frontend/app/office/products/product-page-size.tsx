"use client";
// Pilihan bilangan produk setiap halaman.

import { useRouter, useSearchParams } from "next/navigation";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PAGE_SIZES = [10, 20, 50, 100];

type ProductPageSizeProps = {
  totalPages: number;
};

// export function ProductPageSize() {
export function ProductPageSize({totalPages}: ProductPageSizeProps) {

  const router = useRouter();

  const searchParams = useSearchParams();
  const currentLimit = searchParams.get("limit") ?? "10";

  function handleChange(value: string | null) {
    if (value === null) return;

    const params = new URLSearchParams(searchParams.toString());

    params.set("limit", value);

    // When changing page size, return to page 1
    params.set("page", "1");

    router.push(`/office/products?${params.toString()}`);
  }

  if (totalPages <= 1) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">
        Rows per page:
      </span>

      <Select
        value={currentLimit}
        onValueChange={handleChange}
      >
        <SelectTrigger className="w-[80px]">
          <SelectValue />
        </SelectTrigger>

        <SelectContent>
          {PAGE_SIZES.map((size) => (
            <SelectItem
              key={size}
              value={String(size)}
            >
              {size}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}