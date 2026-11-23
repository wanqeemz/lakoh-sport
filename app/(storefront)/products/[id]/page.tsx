import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getProduct } from "@/lib/api/products";
import { ProductPurchase } from "@/components/products/product-purchase";


type ProductPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function ProductPage({
  params,
}: ProductPageProps) {
  const { id } = await params;

  const productId = Number(id);

  if (!Number.isInteger(productId) || productId <= 0) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold">
            Product not found
          </h1>

          <Button className="mt-4">
            <Link href="/products">
              Back to Products
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  let product;

  try {
    const result = await getProduct(productId);
    product = result.data;
  } catch {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold">
            Product not found
          </h1>

          <Button className="mt-4">
            <Link href="/products">
              Back to Products
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">

      <main className="mx-auto max-w-7xl px-6 py-10">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="aspect-square overflow-hidden rounded-xl bg-muted">
            {product.image ? (
              <img
                src={`${process.env.NEXT_PUBLIC_API_URL}${product.image}`}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                No image
              </div>
            )}
          </div>

          <div className="flex flex-col justify-center">
            <p className="text-sm text-muted-foreground">
              Lakoh Sport
            </p>

            <h1 className="mt-2 text-4xl font-bold">
              {product.name}
            </h1>

            <p className="mt-4 text-2xl font-bold">
              RM {Number(product.price).toFixed(2)}
            </p>

            <p className="mt-6 text-muted-foreground">
              Premium sports jersey suitable for
              training, teams, clubs, and sports events.
            </p>

            <ProductPurchase
              productId={product.id}
              name={product.name}
              image={product.image}
              price={Number(product.price)}
              variants={product.variants}
            />

          </div>
        </div>
      </main>
    </div>
  );
}