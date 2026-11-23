import { ProductForm } from "./product-form";
import { getProducts } from "@/lib/api";
// import { ProductCard } from "./product-card";
import { ProductTable } from "./product-table";
import { ProductDialog } from "./product-dialog";
import { ProductSearch } from "./product-search";
import { ProductPagination } from "./product-pagination";
import { ProductPageSize } from "./product-page-size";
import type { ProductListResponse } from "@/lib/types/product";

type ProductsPageProps = {
  searchParams: Promise<{
    search?: string;
    page?: string;
    limit?: string;
  }>;
};

// export default async function ProductsPage() {
export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {

  // throw new Error("Test products error");

  const params = await searchParams;

  const search =
    typeof params.search === "string"
      ? params.search
      : "";

  const page =
    typeof params.page === "string"
      ? Number(params.page)
      : 1;
  
  const limit =
    typeof params.limit === "string"
      ? Number(params.limit)
      : 10;

  const response = await getProducts({
    search,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    // limit: 10,
    limit: Number.isInteger(limit) && limit > 0 ? limit : 10,
  });

  const products = response.data;
  const pagination = response.pagination;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Products
          </h1>

          <p className="text-muted-foreground">
            Manage your Lakoh Sport products.
          </p>
        </div>

        <div className="flex flex-col items-end gap-6">
          <ProductDialog />
          <ProductSearch />
        </div>
      </div>

      <ProductTable products={products} />

      <div className="flex items-center justify-between">
        <ProductPageSize 
          totalPages={pagination.totalPages}
        />

        <ProductPagination
          page={pagination.page}
          totalPages={pagination.totalPages}
        />
      </div>

    </div>
  );
}