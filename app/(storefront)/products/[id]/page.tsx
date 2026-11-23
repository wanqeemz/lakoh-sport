import Link from "next/link";
import { ChevronRight, ImageOff, PackageX, RotateCcw, ShieldCheck, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProductPurchase } from "@/components/products/product-purchase";
import { CATEGORY_LABELS, CATEGORY_LABEL_ONE, getProduct, getProducts, totalStock, type Product } from "@/lib/api/products";

type ProductPageProps = {
  params: Promise<{
    id: string;
  }>;
};

const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${process.env.NEXT_PUBLIC_API_URL}${path}`);
const money = (value: string | number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(value));

// Shown when a product has no description of its own.
const DEFAULT_DESCRIPTION: Record<Product["category"], string> = {
  JERSEY: "Sports jersey for training, teams, clubs and match days.",
  PANTS: "Sports pants made for training and match days.",
  SOCKS: "Sports socks for training and match days.",
  ACCESSORY: "Sports accessory from Lakoh Sport.",
};

function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-24">
      <div className="text-center">
        <PackageX className="mx-auto size-12 text-muted-foreground" />
        <h1 className="mt-4 font-heading text-3xl font-bold uppercase">Product not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been removed from the shop.</p>
        <Button className="mt-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/products" />}>
          Back to Shop
        </Button>
      </div>
    </main>
  );
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) return <NotFound />;

  let product: Product;
  try {
    product = (await getProduct(productId)).data;
  } catch {
    return <NotFound />;
  }

  // A few more from the same category (not essential).
  let related: Product[] = [];
  try {
    related = (await getProducts({ category: product.category, inStock: true, limit: 5 })).data.filter((item) => item.id !== product.id).slice(0, 4);
  } catch {}

  const stock = totalStock(product);
  const categoryHref = `/products?category=${product.category.toLowerCase()}`;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/products" className="hover:text-foreground">
          Shop
        </Link>
        <ChevronRight className="size-3.5" />
        <Link href={categoryHref} className="hover:text-foreground">
          {CATEGORY_LABELS[product.category]}
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        <div className="relative aspect-square overflow-hidden rounded-2xl border bg-white">
          {product.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl(product.image)} alt={product.name} className="h-full w-full object-contain p-6" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-card to-secondary text-muted-foreground">
              <ImageOff className="size-14 stroke-[1.2]" />
              <span className="text-sm">Photo coming soon</span>
            </div>
          )}
          {!stock && (
            <span className="absolute left-4 top-4 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold uppercase text-white">Sold out</span>
          )}
        </div>

        <div className="flex flex-col">
          <Link
            href={categoryHref}
            className="w-fit rounded-full bg-ink px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-foreground hover:bg-ink/85"
          >
            {CATEGORY_LABEL_ONE[product.category]}
          </Link>

          <h1 className="text-display mt-4 text-4xl font-extrabold sm:text-5xl">{product.name}</h1>

          <p className="mt-4 font-heading text-3xl font-bold">{money(product.price)}</p>

          <p className="mt-5 whitespace-pre-line leading-7 text-muted-foreground">{product.description || DEFAULT_DESCRIPTION[product.category]}</p>

          <ProductPurchase productId={product.id} name={product.name} image={product.image} price={Number(product.price)} variants={product.variants} />

          <ul className="mt-8 grid gap-3 border-t pt-6 text-sm sm:grid-cols-3">
            {[
              { icon: Truck, title: "Delivery", text: "Shipped with tracking" },
              { icon: ShieldCheck, title: "Secure payment", text: "Pay online with Billplz" },
              { icon: RotateCcw, title: "Need help?", text: "Contact Lakoh Sport about your order" },
            ].map((item) => (
              <li key={item.title} className="flex items-start gap-2.5">
                <item.icon className="mt-0.5 size-5 shrink-0 text-brand-strong" />
                <span>
                  <span className="block font-medium">{item.title}</span>
                  <span className="text-muted-foreground">{item.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="text-display text-3xl font-extrabold sm:text-4xl">More {CATEGORY_LABELS[product.category]}</h2>
            <Link href={categoryHref} className="text-sm underline underline-offset-4">
              See all
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
            {related.map((item) => (
              <Link key={item.id} href={`/products/${item.id}`} className="group overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-lg">
                <div className="aspect-square bg-white">
                  {item.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl(item.image)} alt={item.name} loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-105" />
                  )}
                </div>
                <div className="border-t p-3">
                  <p className="truncate font-heading text-base font-bold uppercase">{item.name}</p>
                  <p className="text-sm font-semibold">{money(item.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
