"use client";
// PAPARAN KEDAI: tapisan kategori/harga/saiz, carian, susunan, grid produk dan halaman.
// Tapisan disimpan dalam URL supaya boleh dikongsi.

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { WishlistButton } from "@/components/products/wishlist-button";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, ImageOff, Loader2, PackageSearch, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { API_URL } from "@/lib/config";
import {
  CATEGORY_LABELS,
  CATEGORY_LABEL_ONE,
  PRODUCT_CATEGORIES,
  PRODUCT_SORTS,
  getProducts,
  sizeSummary,
  totalStock,
  type Product,
  type ProductCategory,
  type ProductListResponse,
  type ProductSort,
  productImages,
} from "@/lib/api/products";
import { CardGallery } from "@/components/shop/card-gallery";
import { cn } from "@/lib/utils";
import { ColorSwatch } from "@/components/products/color-picker";

const PAGE_SIZE = 12;
const LOW_STOCK = 5;
const money = (value: number | string) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(value));
const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL?.replace(/\/$/, "")}/${path.replace(/^\//, "")}`);

/** Filters live in the URL (shareable, back button works): ?q=&category=socks&min=&max=&stock=1&sort=&page= */
type Filters = {
  q: string;
  category: ProductCategory | null;
  min: string;
  max: string;
  inStock: boolean;
  sort: ProductSort;
  page: number;
};

// Baca tapisan dari URL.
function readFilters(params: URLSearchParams): Filters {
  const category = params.get("category")?.toUpperCase();
  const sort = params.get("sort");
  const page = Number(params.get("page"));
  return {
    q: params.get("q") ?? "",
    category: (PRODUCT_CATEGORIES as readonly string[]).includes(category ?? "") ? (category as ProductCategory) : null,
    min: params.get("min") ?? "",
    max: params.get("max") ?? "",
    inStock: params.get("stock") === "1",
    sort: PRODUCT_SORTS.some((option) => option.value === sort) ? (sort as ProductSort) : "newest",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

function toQuery(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.category) params.set("category", filters.category.toLowerCase());
  if (filters.min) params.set("min", filters.min);
  if (filters.max) params.set("max", filters.max);
  if (filters.inStock) params.set("stock", "1");
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

const price = (value: string) => (value.trim() === "" || Number.isNaN(Number(value)) || Number(value) < 0 ? undefined : Number(value));

// Komponen utama paparan kedai.
export function ShopView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = readFilters(params);
  const queryKey = toQuery(filters);

  const [result, setResult] = useState<ProductListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState(filters.q);
  const [priceDraft, setPriceDraft] = useState({ min: filters.min, max: filters.max });
  const [showFilters, setShowFilters] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Keep the inputs in step when the URL changes (back button, chips, clear all).
  const [synced, setSynced] = useState(queryKey);
  if (synced !== queryKey) {
    setSynced(queryKey);
    setSearch(filters.q);
    setPriceDraft({ min: filters.min, max: filters.max });
  }

  // Kemas kini tapisan (dan URL).
  function update(changes: Partial<Filters>, keepPage = false) {
    const next = { ...filters, ...changes, ...(keepPage ? {} : { page: 1 }) };
    const qs = toQuery(next);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Load the products for the current filters.
  // Muat produk setiap kali tapisan berubah.
  useEffect(() => {
    const controller = new AbortController();
    const current = readFilters(new URLSearchParams(queryKey));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for this request
    setLoading(true);
    getProducts(
      {
        search: current.q.trim() || undefined,
        category: current.category ?? undefined,
        minPrice: price(current.min),
        maxPrice: price(current.max),
        inStock: current.inStock,
        sort: current.sort,
        page: current.page,
        limit: PAGE_SIZE,
      },
      { signal: controller.signal }
    )
      .then((data) => {
        setResult(data);
        setError("");
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unable to load products");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryKey, retry]);

  // Search as you type (short pause), or straight away on Enter.
  useEffect(() => {
    if (search.trim() === filters.q.trim()) return;
    const timer = window.setTimeout(() => update({ q: search }), 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the typed text changes
  }, [search]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    update({ q: search });
  }

  function applyPrice(event?: FormEvent) {
    event?.preventDefault();
    let { min, max } = priceDraft;
    if (min && max && Number(min) > Number(max)) [min, max] = [max, min];
    update({ min, max });
    setShowFilters(false);
  }

  function goToPage(page: number) {
    update({ page }, true);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const clearAll = () => router.replace(pathname, { scroll: false });

  const counts = result?.facets.categories;
  const allCount = counts ? PRODUCT_CATEGORIES.reduce((sum, key) => sum + counts[key], 0) : null;
  const range = result?.facets.priceRange;
  const total = result?.pagination.total ?? 0;
  const totalPages = result?.pagination.totalPages ?? 1;
  const first = total ? (filters.page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(total, filters.page * PAGE_SIZE);

  const chips = [
    filters.q && { key: "q", label: `“${filters.q}”`, clear: () => update({ q: "" }) },
    filters.category && { key: "category", label: CATEGORY_LABELS[filters.category], clear: () => update({ category: null }) },
    (filters.min || filters.max) && {
      key: "price",
      label: filters.min && filters.max ? `${money(filters.min)} – ${money(filters.max)}` : filters.min ? `From ${money(filters.min)}` : `Up to ${money(filters.max)}`,
      clear: () => update({ min: "", max: "" }),
    },
    filters.inStock && { key: "stock", label: "In stock", clear: () => update({ inStock: false }) },
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const filterPanel = (
    <div className="space-y-6">
      <form onSubmit={applyPrice} className="space-y-3">
        <h3 className="font-heading text-lg font-bold uppercase">Price (RM)</h3>
        <div className="flex items-center gap-2">
          <input
            aria-label="Minimum price"
            inputMode="decimal"
            placeholder={range ? String(Math.floor(range.min)) : "Min"}
            value={priceDraft.min}
            onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && setPriceDraft({ ...priceDraft, min: event.target.value })}
            className="h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-sm"
          />
          <span className="text-muted-foreground">–</span>
          <input
            aria-label="Maximum price"
            inputMode="decimal"
            placeholder={range ? String(Math.ceil(range.max)) : "Max"}
            value={priceDraft.max}
            onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && setPriceDraft({ ...priceDraft, max: event.target.value })}
            className="h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Under RM50", min: "", max: "50" },
            { label: "RM50 – 100", min: "50", max: "100" },
            { label: "RM100+", min: "100", max: "" },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setPriceDraft({ min: preset.min, max: preset.max });
                update({ min: preset.min, max: preset.max });
              }}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs hover:border-foreground",
                filters.min === preset.min && filters.max === preset.max && "border-ink bg-ink text-ink-foreground"
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <Button type="submit" variant="outline" className="w-full">
          Apply price
        </Button>
      </form>

      <div className="space-y-3">
        <h3 className="font-heading text-lg font-bold uppercase">Availability</h3>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--brand-strong)]" checked={filters.inStock} onChange={(event) => update({ inStock: event.target.checked })} />
          In stock only
        </label>
      </div>

      {chips.length > 0 && (
        <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={clearAll}>
          Clear all filters
        </Button>
      )}
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:py-10">
      {/* Banner + search */}
      <section className="bg-stadium relative isolate overflow-hidden rounded-2xl p-6 sm:p-10">
        {/* The Lakoh store (racks and the lit LAKOH sign), darkened on the left so the text stays readable. */}
        <Image
          src="/images/shop-hero.webp"
          alt=""
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 1280px) 100vw, 1232px"
          className="pointer-events-none -z-20 object-cover object-[62%_38%]"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/60 sm:bg-transparent sm:bg-gradient-to-r sm:from-ink/95 sm:via-ink/55 sm:to-ink/15" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/5 bg-gradient-to-t from-ink/70 to-transparent" />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-3 flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
              <span aria-hidden className="h-[3px] w-10 bg-brand" />
              Lakoh Sport store
            </p>
            <h1 className="text-display text-5xl font-extrabold sm:text-6xl">Shop</h1>
            <p className="mt-3 max-w-xl text-balance text-ink-muted">
              Jerseys, pants, socks and more, ready to wear.
              {/* Second sentence on its own line, so no word is left alone at the end. */}
              <span className="sm:block"> Or design a kit that is all yours.</span>
            </p>
          </div>
          <Link
            href="/jersey-designer"
            className="inline-flex h-11 w-fit shrink-0 items-center gap-2 rounded-lg border border-white/20 bg-ink/70 px-5 text-sm font-semibold backdrop-blur-sm hover:bg-ink/85"
          >
            <Sparkles className="size-4 text-brand" /> Design your own
          </Link>
        </div>
        <form onSubmit={submitSearch} role="search" className="mt-7 flex max-w-2xl items-center gap-2 rounded-xl bg-background p-1.5 shadow-xl shadow-black/20">
          <Search className="ml-2.5 size-5 shrink-0 text-muted-foreground" />
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search jerseys, pants, socks…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => update({ q: "" })} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          )}
          <Button type="submit" variant="brand" size="lg" className="h-10 px-5">
            Search
          </Button>
        </form>
      </section>

      {/* Category tabs */}
      <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" ref={topRef}>
        {[null, ...PRODUCT_CATEGORIES].map((key) => {
          const active = filters.category === key;
          const count = key ? counts?.[key] : allCount;
          return (
            <button
              key={key ?? "ALL"}
              type="button"
              aria-pressed={active}
              onClick={() => update({ category: key })}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-foreground",
                active && "border-ink bg-ink text-ink-foreground hover:border-ink"
              )}
            >
              {key ? CATEGORY_LABELS[key] : "All products"}
              {count != null && (
                <span className={cn("rounded-full px-1.5 text-xs", active ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground")}>{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        {/* Filters (desktop) */}
        <aside className="hidden h-fit rounded-2xl border bg-card p-5 lg:sticky lg:top-24 lg:block">{filterPanel}</aside>

        <div className="min-w-0 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {loading && !result ? (
                "Loading products…"
              ) : total ? (
                <>
                  Showing <span className="font-medium text-foreground">{first}–{last}</span> of{" "}
                  <span className="font-medium text-foreground">{total}</span> product{total === 1 ? "" : "s"}
                </>
              ) : (
                "No products found"
              )}
              {loading && result && <Loader2 className="ml-2 inline size-4 animate-spin" />}
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" className="lg:hidden" aria-expanded={showFilters} onClick={() => setShowFilters((open) => !open)}>
                <SlidersHorizontal className="size-4" /> Filters{chips.length ? ` (${chips.length})` : ""}
              </Button>
              <label className="flex items-center gap-2 text-sm">
                <span className="hidden text-muted-foreground sm:inline">Sort by</span>
                <select
                  aria-label="Sort products"
                  value={filters.sort}
                  onChange={(event) => update({ sort: event.target.value as ProductSort })}
                  className="h-9 rounded-lg border bg-card px-2.5 text-sm"
                >
                  {PRODUCT_SORTS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Filters (mobile) */}
          {showFilters && <div className="rounded-2xl border bg-card p-5 lg:hidden">{filterPanel}</div>}

          {/* Active filters */}
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.clear}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand/25 px-3 py-1 text-xs font-medium hover:bg-brand/40"
                  aria-label={`Remove filter ${chip.label}`}
                >
                  {chip.label} <X className="size-3" />
                </button>
              ))}
              <button type="button" onClick={clearAll} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                Clear all
              </button>
            </div>
          )}

          {/* Results */}
          {error ? (
            <div role="alert" className="rounded-2xl border bg-card p-8 text-center">
              <p className="text-sm text-destructive">{error}</p>
              <Button className="mt-4" variant="outline" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </Button>
            </div>
          ) : !result && loading ? (
            <div role="status" className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="animate-pulse overflow-hidden rounded-xl border bg-card">
                  <div className="aspect-square bg-muted" />
                  <div className="space-y-2 p-4">
                    <div className="h-3 w-1/3 rounded bg-muted" />
                    <div className="h-4 w-2/3 rounded bg-muted" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Loading products…</span>
            </div>
          ) : result && result.data.length === 0 ? (
            <div className="rounded-2xl border bg-card px-6 py-16 text-center">
              <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-muted">
                <PackageSearch className="size-7 text-muted-foreground" />
              </span>
              <h2 className="mt-5 font-heading text-2xl font-bold uppercase">No products found</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                {chips.length ? "Try a different search or remove some filters." : "New products are on their way. Check back soon."}
              </p>
              {chips.length > 0 && (
                <Button className="mt-6" variant="outline" onClick={clearAll}>
                  Clear all filters
                </Button>
              )}
            </div>
          ) : (
            <div className={cn("grid grid-cols-2 gap-4 transition-opacity sm:gap-5 md:grid-cols-3", loading && "opacity-60")}>
              {result?.data.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-1.5 pt-4">
              <Button variant="outline" size="lg" disabled={filters.page <= 1 || loading} onClick={() => goToPage(filters.page - 1)}>
                Previous
              </Button>
              {Array.from({ length: totalPages }, (_, index) => index + 1)
                .filter((page) => page === 1 || page === totalPages || Math.abs(page - filters.page) <= 1)
                .map((page, index, pages) => (
                  <span key={page} className="flex items-center gap-1.5">
                    {index > 0 && page - pages[index - 1] > 1 && <span className="px-1 text-muted-foreground">…</span>}
                    <Button
                      variant={page === filters.page ? "default" : "outline"}
                      size="icon-lg"
                      aria-current={page === filters.page ? "page" : undefined}
                      disabled={loading}
                      onClick={() => goToPage(page)}
                    >
                      {page}
                    </Button>
                  </span>
                ))}
              <Button variant="outline" size="lg" disabled={filters.page >= totalPages || loading} onClick={() => goToPage(filters.page + 1)}>
                Next
              </Button>
            </nav>
          )}
        </div>
      </div>
    </main>
  );
}

// Kad satu produk dalam grid.
function ProductCard({ product }: { product: Product }) {
  const stock = totalStock(product);
  const sizes = [...new Set(product.variants.filter((variant) => variant.stock > 0).map((variant) => variant.size))];
  const colors = product.colors ?? [];
  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-1 hover:border-brand-strong/40 hover:shadow-xl hover:shadow-ink/10">
      <div className="relative aspect-square overflow-hidden bg-white">
        {productImages(product).length ? (
          <CardGallery href={`/products/${product.id}`} images={productImages(product).map(imageUrl)} name={product.name} dimmed={!stock} />
        ) : (
          <Link href={`/products/${product.id}`} tabIndex={-1} aria-hidden className="flex h-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-card to-secondary text-muted-foreground">
            <ImageOff className="size-9 stroke-[1.3]" />
            <span className="text-xs">Photo coming soon</span>
          </Link>
        )}
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-foreground">
          {CATEGORY_LABEL_ONE[product.category]}
        </span>
        {!stock ? (
          <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-white">Sold out</span>
        ) : stock <= LOW_STOCK ? (
          <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-ink">Only {stock} left</span>
        ) : null}
        <WishlistButton productId={product.id} productName={product.name} className="absolute bottom-2.5 left-2.5" />
        <span aria-hidden className="pointer-events-none absolute bottom-2.5 right-2.5 flex size-9 items-center justify-center rounded-full bg-ink text-ink-foreground transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
          <ArrowUpRight className="size-4" />
        </span>
      </div>
      <Link href={`/products/${product.id}`} className="flex flex-1 flex-col gap-1.5 border-t p-3.5 outline-none focus-visible:bg-muted/50 sm:p-4">
        <h2 className="line-clamp-2 font-heading text-lg font-bold uppercase leading-tight">{product.name}</h2>
        <p className="font-bold">{money(product.price)}</p>
        {colors.length > 0 && (
          <div className="flex items-center gap-1.5" title={colors.map((color) => color.name).join(", ")}>
            {colors.slice(0, 6).map((color) => (
              <ColorSwatch key={color.name} color={color} className="size-4 ring-1 ring-background" />
            ))}
            <span className="text-xs text-muted-foreground">
              {colors.length > 6 ? `+${colors.length - 6} · ` : ""}
              {colors.length} color{colors.length === 1 ? "" : "s"}
            </span>
          </div>
        )}
        <p className="mt-auto truncate text-xs text-muted-foreground">{sizes.length ? `Sizes: ${sizeSummary(sizes)}` : "Out of stock"}</p>
      </Link>
    </div>
  );
}
