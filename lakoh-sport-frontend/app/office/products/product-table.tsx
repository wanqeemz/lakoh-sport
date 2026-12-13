"use client";
// JADUAL PRODUK: gambar, nama, harga, stok, status papar dan butang tindakan.

import Image from "next/image";
import { ProductEditDialog } from "./product-edit-dialog";
import { ProductDeleteDialog } from "./product-delete-dialog";
import { VisibilityToggle } from "./visibility-toggle";
import { API_URL } from "@/lib/config";
import type { Product } from "@/lib/types/product";

import { CATEGORY_LABEL_ONE, sizeSummary } from "@/lib/api/products";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ProductTableProps = {
  products: Product[];
};

export function ProductTable({
  products,
}: ProductTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Image</TableHead>
          <TableHead>ID</TableHead>
          <TableHead>Product Name</TableHead>
          <TableHead>Category</TableHead>
          <TableHead>Stock</TableHead>
          <TableHead>Price</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {products.length === 0 ? (
          <TableRow>
            <TableCell
              colSpan={7}
              className="h-24 text-center"
            >
              No products found.
            </TableCell>
          </TableRow>
        ) : (
          products.map((product) => (
            <TableRow key={product.id}>
              <TableCell>
                {product.image ? (
                  <Image
                    src={`${API_URL}${product.image}`}
                    alt={product.name}
                    width={56}
                    height={56}
                    // Gambar dari backend dimuat terus (pengoptimum Next menyekat alamat localhost).
                    unoptimized
                    className="size-14 rounded-md border object-cover"
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    No image
                  </span>
                )}
              </TableCell>

              <TableCell>
                {product.id}
              </TableCell>

              <TableCell className="min-w-[180px] font-medium">
                {product.name}
                {product.isActive === false && (
                  <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-700 dark:text-amber-300">Hidden</span>
                )}
              </TableCell>

              <TableCell>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                  {CATEGORY_LABEL_ONE[product.category] ?? product.category}
                </span>
              </TableCell>

              <TableCell className="whitespace-nowrap text-sm">
                {(() => {
                  const stock = product.variants.reduce((sum, variant) => sum + variant.stock, 0);
                  return stock ? stock : <span className="font-medium text-red-600 dark:text-red-400">Sold out</span>;
                })()}
                <span className="block text-xs text-muted-foreground">
                  {sizeSummary(product.variants.map((variant) => variant.size), ", ")}
                </span>
                {/* Products with colours: stock of each colour. */}
                {(product.colors ?? []).length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {(product.colors ?? []).map((color) => (
                      <span key={color.name} className="inline-flex items-center gap-1.5">
                        <span className="size-3 shrink-0 rounded-full border" style={{ backgroundColor: color.hex }} />
                        {color.name}: {product.variants.filter((variant) => variant.color === color.name).reduce((sum, variant) => sum + variant.stock, 0)}
                      </span>
                    ))}
                  </span>
                )}
              </TableCell>

              <TableCell className="whitespace-nowrap font-medium">
                {new Intl.NumberFormat("en-MY", {
                  style: "currency",
                  currency: "MYR",
                }).format(Number(product.price))}
              </TableCell>

              <TableCell>
                <div className="flex justify-end gap-2">
                  <VisibilityToggle product={product} />
                  <ProductEditDialog product={product} />

                  <ProductDeleteDialog product={product} />
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}