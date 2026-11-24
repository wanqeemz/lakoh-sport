"use client";

import { ProductEditDialog } from "./product-edit-dialog";
import { ProductDeleteDialog } from "./product-delete-dialog";
import { API_URL } from "@/lib/config";
import type { Product } from "@/lib/types/product";

import { CATEGORY_LABEL_ONE, sizeLabel } from "@/lib/api/products";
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
                  <img
                    src={`${API_URL}${product.image}`}
                    alt={product.name}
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
                  {product.variants.map((variant) => sizeLabel(variant.size)).join(", ")}
                </span>
              </TableCell>

              <TableCell className="whitespace-nowrap font-medium">
                {new Intl.NumberFormat("en-MY", {
                  style: "currency",
                  currency: "MYR",
                }).format(Number(product.price))}
              </TableCell>

              <TableCell>
                <div className="flex justify-end gap-2">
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