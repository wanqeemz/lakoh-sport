import Link from "next/link";
import { ArrowUpRight, Shirt, Sparkles } from "lucide-react";
import { getProducts } from "@/lib/api/products";

export default async function ProductsPage() {
  const result = await getProducts();
  const products = result.data;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-10 px-6 py-10">
      <section className="bg-stadium flex flex-col justify-between gap-6 rounded-2xl p-6 sm:flex-row sm:items-end sm:p-10">
        <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[.18em] text-brand">
            <Shirt className="size-5" /> Lakoh Sport store
          </p>
          <h1 className="text-display text-5xl font-extrabold sm:text-6xl">Shop</h1>
          <p className="mt-4 max-w-xl text-ink-muted">Ready-made jerseys you can buy now, or design one that is all yours.</p>
        </div>
        <Link
          href="/jersey-designer"
          className="inline-flex h-11 w-fit shrink-0 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/85"
        >
          <Sparkles className="size-4" /> Design your own
        </Link>
      </section>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {products.map((product: any) => (
          <Link
            key={product.id}
            href={`/products/${product.id}`}
            className="group overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-1 hover:border-brand-strong/40 hover:shadow-xl hover:shadow-ink/10"
          >
            <div className="relative aspect-square bg-white">
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`${process.env.NEXT_PUBLIC_API_URL}${product.image}`}
                  alt={product.name}
                  className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No image</div>
              )}
              <span className="absolute bottom-3 right-3 flex size-9 items-center justify-center rounded-full bg-ink text-ink-foreground transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
                <ArrowUpRight className="size-4" />
              </span>
            </div>

            <div className="flex items-end justify-between gap-3 border-t p-4">
              <div className="min-w-0">
                <h2 className="truncate font-heading text-xl font-bold uppercase">{product.name}</h2>
                <p className="text-xs text-muted-foreground">Teamwear / Jersey</p>
              </div>
              <p className="shrink-0 font-bold">RM {Number(product.price).toFixed(2)}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
