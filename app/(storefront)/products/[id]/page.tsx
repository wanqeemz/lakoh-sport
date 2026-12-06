// HALAMAN BUTIRAN PRODUK: galeri gambar, warna, saiz, harga, butang beli dan ulasan.
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, ImageOff, MessageCircle, PackageX, ShieldCheck, Sparkles, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProductPurchase } from "@/components/products/product-purchase";
import { WishlistButton } from "@/components/products/wishlist-button";
import { TeamOrderBuilder } from "@/components/products/team-order-builder";
import { ProductColorGallery } from "@/components/products/product-gallery";
import { ProductDetails } from "@/components/products/product-details";
import { ProductReviews } from "@/components/products/product-reviews";
import { Stars } from "@/components/reviews/stars";
import {
  CATEGORY_LABELS,
  CATEGORY_LABEL_ONE,
  compareSizes,
  getProduct,
  getProducts,
  productColors,
  productImages,
  sizeLabel,
  sizeSummary,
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
  { icon: ShieldCheck, title: "Secure payment", text: "Pay by card or QR" },
  { icon: MessageCircle, title: "Need help?", text: "Contact Lakoh Sport about your order" },
];

// Paparan apabila produk tidak dijumpai atau disembunyikan.
function NotFound({ hidden = false }: { hidden?: boolean }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-24">
      <div className="text-center">
        <PackageX className="mx-auto size-12 text-muted-foreground" />
        <h1 className="mt-4 font-heading text-3xl font-bold uppercase">{hidden ? "Not available right now" : "Product not found"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{hidden ? "This product isn't available right now. Have a look at the rest of the shop." : "It may have been removed from the shop."}</p>
        <Button className="mt-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/products" />}>
          Back to Shop
        </Button>
      </div>
    </main>
  );
}

/** Title, description and share preview (WhatsApp, Facebook, Google) for each product. */
// Tajuk dan gambar untuk SEO / perkongsian media sosial.
export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const productId = Number((await params).id);
  if (!Number.isSafeInteger(productId) || productId <= 0) return { title: "Product not found | Lakoh Sport" };
  let product: Product;
  try {
    product = (await getProduct(productId)).data;
  } catch {
    return { title: "Product not found | Lakoh Sport", robots: { index: false } };
  }
  if (!product || product.isActive === false) return { title: "Not available | Lakoh Sport", robots: { index: false } };
  const text = (product.description?.trim() || DEFAULT_DESCRIPTION[product.category]).replace(/\s+/g, " ");
  const description = `${money(product.price)} · ${text.length > 150 ? `${text.slice(0, 147)}…` : text}`;
  const images = productImages(product).filter((url) => !/\.(mp4|webm|mov)$/i.test(url)).slice(0, 1).map(imageUrl);
  const title = `${product.name} | Lakoh Sport`;
  return {
    title,
    description,
    alternates: { canonical: `/products/${product.id}` },
    openGraph: { type: "website", siteName: "Lakoh Sport", title, description, url: `/products/${product.id}`, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
  };
}

// Komponen utama halaman produk (dijana di server).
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
  // Hidden from the shop by the office: not shown or sold.
  if (product.isActive === false) return <NotFound hidden />;

  // A few more from the same category (not essential).
  let related: Product[] = [];
  try {
    related = (await getProducts({ category: product.category, inStock: true, limit: 5 })).data.filter((item) => item.id !== product.id).slice(0, 4);
  } catch {}

  const stock = totalStock(product);
  const categoryHref = `/products?category=${product.category.toLowerCase()}`;
  const colors = productColors(product);
  // Each size once (colours share the sizes).
  const sizes = [...new Set(product.variants.map((variant) => variant.size))]
    .sort(compareSizes)
    .map(sizeLabel);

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
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14">
          {/* Image */}
          <div className="lg:col-start-1 lg:row-start-1">
            <ProductColorGallery productId={product.id} colors={colors} variants={product.variants} images={productImages(product).map(imageUrl)} name={product.name} badge={CATEGORY_LABEL_ONE[product.category]} soldOut={!stock} />
          </div>

          {/* Name, price, buy (right column; on phones right after the photos) */}
          <div className="flex flex-col lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">Lakoh Sport · {CATEGORY_LABEL_ONE[product.category]}</p>
            <div className="mt-3 flex items-start justify-between gap-4">
              <h1 className="text-display text-5xl font-extrabold sm:text-6xl">{product.name}</h1>
              <WishlistButton productId={product.id} productName={product.name} size="lg" className="mt-1 shrink-0" />
            </div>

            <div className="mt-5 flex flex-wrap items-end gap-3">
              <p className="font-heading text-4xl font-extrabold leading-none">{money(product.price)}</p>
              {stock > 0 && (
                <span className="mb-0.5 rounded-full bg-brand/30 px-2.5 py-1 text-xs font-semibold text-ink">
                  {sizes.length > 1 ? `${sizes.length} sizes` : sizes[0]}
                </span>
              )}
              {colors.length > 1 && (
                <span className="mb-0.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{colors.length} colors</span>
              )}
            </div>
            {product.reviewSummary?.count ? (
              <a href="#reviews" className="mt-3 inline-flex w-fit items-center gap-2 text-sm hover:underline">
                <Stars rating={product.reviewSummary.average ?? 0} />
                <span className="font-semibold">{product.reviewSummary.average?.toFixed(1)}</span>
                <span className="text-muted-foreground">
                  ({product.reviewSummary.count} review{product.reviewSummary.count === 1 ? "" : "s"})
                </span>
              </a>
            ) : null}

            <div className="mt-4 border-t pt-1">
              <ProductPurchase productId={product.id} name={product.name} image={product.image} price={Number(product.price)} variants={product.variants} category={product.category} sizeChart={product.sizeChart} colors={colors} />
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

          {/* Description and details: under the photos on wide screens, after "buy" on phones */}
          <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
            <ProductDetails
              description={product.description || DEFAULT_DESCRIPTION[product.category]}
              specs={[
                  ["Category", CATEGORY_LABEL_ONE[product.category]],
                  ...(colors.length ? [["Colors", colors.map((color) => color.name).join(", ")]] : []),
                  ["Sizes", sizeSummary([...new Set(product.variants.map((variant) => variant.size))], ", ") || "-"],
                  ...(product.code ? [[product.category === "JERSEY" ? "Jersey code" : "Product code", product.code]] : []),
              ] as [string, string][]}
            />
          </div>
        </div>

        {product.category === "JERSEY" && (
          <Suspense fallback={null}>
            <TeamOrderBuilder productId={product.id} name={product.name} image={product.image} price={Number(product.price)} variants={product.variants} sizeChart={product.sizeChart} colors={colors} />
          </Suspense>
        )}

        <ProductReviews productId={product.id} />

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
                  <div className="relative aspect-square overflow-hidden bg-white">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl(item.image)} alt={item.name} loading="lazy" className="relative h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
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
