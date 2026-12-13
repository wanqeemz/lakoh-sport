// OFFICE - SENARAI PRODUK: carian, jadual produk, halaman, tambah/edit/padam.

import { getProducts } from "@/lib/api";
import { ProductTable } from "./product-table";
import { ProductDialog } from "./product-dialog";
import { ProductSearch } from "./product-search";
import { ProductPagination } from "./product-pagination";
import { ProductPageSize } from "./product-page-size";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Package } from "lucide-react";

type ProductsPageProps = {
  searchParams: Promise<{
    search?: string;
    page?: string;
    limit?: string;
  }>;
};

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;

  const search =
    typeof params.search === "string" ? params.search : "";

  const page =
    typeof params.page === "string" ? Number(params.page) : 1;

  const limit =
    typeof params.limit === "string" ? Number(params.limit) : 10;

  const response = await getProducts({
    search,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? limit : 10,
  });

  const products = response.data;
  const pagination = response.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground">
            Manage your Lakoh Sport products and inventory.
          </p>
        </div>

        <ProductDialog />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Package className="size-5" />
              All Products
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {pagination.total} product
              {pagination.total === 1 ? "" : "s"} found
            </p>
          </div>

          <div className="w-full sm:max-w-sm">
            <ProductSearch />
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto">
            <ProductTable products={products} />
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <ProductPageSize totalPages={pagination.totalPages} />

            <ProductPagination
              page={pagination.page}
              totalPages={pagination.totalPages}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
