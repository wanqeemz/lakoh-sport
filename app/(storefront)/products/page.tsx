import Link from "next/link";
import { getProducts } from "@/lib/api/products";
import { Button } from "@/components/ui/button";

export default async function ProductsPage() {
  const result = await getProducts();
  const products = result.data;

  return (
    <div className="min-h-screen bg-background">

      <main className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">
            Jerseys
          </h1>

          <p className="mt-2 text-muted-foreground">
            Explore our latest sports jerseys.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product: any) => (
            <div
              key={product.id}
              className="overflow-hidden rounded-lg border bg-background"
            >
              <div className="aspect-square bg-muted">
                {product.image ? (
                  <img
                    src={`${process.env.NEXT_PUBLIC_API_URL}${product.image}`}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No image
                  </div>
                )}
              </div>

              <div className="p-4">
                <h2 className="font-semibold">
                  {product.name}
                </h2>

                <p className="mt-2 font-bold">
                  RM {Number(product.price).toFixed(2)}
                </p>

                <Button
                  className="mt-4 w-full"
                >
                  <Link href={`/products/${product.id}`}>
                    View Product
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}