"use client";

import { ProductEditDialog } from "./product-edit-dialog";
import { ProductDeleteDialog } from "./product-delete-dialog";
import { API_URL } from "@/lib/config";
import type { Product } from "@/lib/types/product";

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
          <TableHead>Price</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {products.length === 0 ? (
          <TableRow>
            <TableCell
              colSpan={5}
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