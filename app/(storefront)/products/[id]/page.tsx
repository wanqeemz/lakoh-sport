import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, ImageOff, MessageCircle, PackageX, ShieldCheck, Sparkles, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProductPurchase } from "@/components/products/product-purchase";
import { TeamOrderBuilder } from "@/components/products/team-order-builder";
import {
  CATEGORY_LABELS,
  CATEGORY_LABEL_ONE,
  PRODUCT_SIZES,
  getProduct,
  getProducts,
  sizeLabel,
  totalStock,
  type Product,
} from "@/lib/api/products";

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

const PERKS = [
  { icon: Truck, title: "Delivery", text: "Shipped with tracking" },
  { icon: ShieldCheck, title: "Secure payment", text: "Pay online with Billplz" },
  { icon: MessageCircle, title: "Need help?", text: "Contact Lakoh Sport about your order" },
];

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
  const sizes = [...product.variants]
    .sort((a, b) => PRODUCT_SIZES.indexOf(a.size) - PRODUCT_SIZES.indexOf(b.size))
    .map((variant) => sizeLabel(variant.size));

  return (
    <main className="w-full">
      {/* Breadcrumb */}
      <div className="border-b bg-card">
        <nav aria-label="Breadcrumb" className="mx-auto flex max-w-7xl flex-wrap items-center gap-1.5 px-4 py-3 text-sm text-muted-foreground sm:px-6">
          <Link href="/products" className="hover:text-foreground">
            Shop
          </Link>
          <ChevronRight className="size-3.5" />
          <Link href={categoryHref} className="hover:text-foreground">
            {CATEGORY_LABELS[product.category]}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="truncate font-medium text-foreground">{product.name}</span>
        </nav>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
          {/* Image */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="relative aspect-square overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_50%_40%,#ffffff_0%,#ffffff_45%,oklch(0.95_0.03_125)_100%)] shadow-sm">
              {/* Pitch lines behind the product */}
              <div aria-hidden className="pointer-events-none absolute inset-6 rounded-2xl border border-ink/[.05]">
                <div className="absolute inset-x-0 top-1/2 border-t border-ink/[.05]" />
                <div className="absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/[.05]" />
              </div>
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl(product.image)}
                  alt={product.name}
                  className="relative h-full w-full object-contain p-8 mix-blend-multiply transition-transform duration-700 hover:scale-105 sm:p-12"
                />
              ) : (
                <div className="relative flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
                  <ImageOff className="size-14 stroke-[1.2]" />
                  <span className="text-sm">Photo coming soon</span>
                </div>
              )}
              <span className="absolute left-4 top-4 rounded-full bg-ink px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-foreground">
                {CATEGORY_LABEL_ONE[product.category]}
              </span>
              {!stock && (
                <span className="absolute right-4 top-4 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold uppercase text-white">Sold out</span>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="flex flex-col">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Lakoh Sport · {CATEGORY_LABEL_ONE[product.category]}</p>
            <h1 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">{product.name}</h1>

            <div className="mt-5 flex flex-wrap items-end gap-3">
              <p className="font-heading text-4xl font-extrabold leading-none">{money(product.price)}</p>
              {stock > 0 && (
                <span className="mb-0.5 rounded-full bg-brand/30 px-2.5 py-1 text-xs font-semibold text-ink">
                  {sizes.length > 1 ? `${sizes.length} sizes` : sizes[0]}
                </span>
              )}
            </div>

            <p className="mt-5 whitespace-pre-line border-l-4 border-brand pl-4 leading-7 text-muted-foreground">
              {product.description || DEFAULT_DESCRIPTION[product.category]}
            </p>

            <div className="mt-2 border-t pt-1">
              <ProductPurchase productId={product.id} name={product.name} image={product.image} price={Number(product.price)} variants={product.variants} />
            </div>

            <ul className="mt-8 grid gap-2 sm:grid-cols-3 sm:gap-3">
              {PERKS.map((perk) => (
                <li key={perk.title} className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm sm:block sm:p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ink text-brand sm:mb-2">
                    <perk.icon className="size-4" />
                  </span>
                  <span>
                    <span className="block font-semibold">{perk.title}</span>
                    <span className="text-muted-foreground">{perk.text}</span>
                  </span>
                </li>
              ))}
            </ul>

            {/* Product details */}
            <dl className="mt-6 divide-y rounded-xl border bg-card text-sm">
              {[
                ["Category", CATEGORY_LABEL_ONE[product.category]],
                ["Sizes", sizes.join(", ") || "-"],
                ["Product code", `LS-${String(product.id).padStart(4, "0")}`],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>

            {product.category === "JERSEY" && (
              <Link href="/jersey-designer" className="bg-stadium group mt-6 flex items-center gap-4 rounded-2xl p-5 transition-transform hover:-translate-y-0.5">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground">
                  <Sparkles className="size-6" />
                </span>
                <span className="flex-1">
                  <span className="block font-heading text-xl font-bold uppercase">Want your own design?</span>
                  <span className="text-sm text-ink-muted">Design a custom jersey with names and numbers in 3D.</span>
                </span>
                <ArrowUpRight className="size-5 text-brand transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            )}
          </div>
        </div>

        {product.category === "JERSEY" && (
          <Suspense fallback={null}>
            <TeamOrderBuilder productId={product.id} name={product.name} image={product.image} price={Number(product.price)} variants={product.variants} />
          </Suspense>
        )}

        {related.length > 0 && (
          <section className="mt-20">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">You may also like</p>
                <h2 className="text-display text-4xl font-extrabold sm:text-5xl">More {CATEGORY_LABELS[product.category]}</h2>
              </div>
              <Link href={categoryHref} className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-ink hover:text-ink-foreground">
                See all <ArrowUpRight className="size-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
              {related.map((item) => (
                <Link
                  key={item.id}
                  href={`/products/${item.id}`}
                  className="group overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-1 hover:border-brand-strong/40 hover:shadow-xl hover:shadow-ink/10"
                >
                  <div className="relative aspect-square bg-white">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl(item.image)} alt={item.name} loading="lazy" className="h-full w-full object-contain p-4 transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <ImageOff className="size-8 stroke-[1.3]" />
                      </div>
                    )}
                    <span className="absolute bottom-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-ink text-ink-foreground transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
                      <ArrowUpRight className="size-4" />
                    </span>
                  </div>
                  <div className="border-t p-3.5">
                    <p className="truncate font-heading text-lg font-bold uppercase">{item.name}</p>
                    <p className="text-sm font-bold">{money(item.price)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
