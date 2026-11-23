"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Box,
  CalendarDays,
  ChevronRight,
  Layers3,
  MapPin,
  Package,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";
import { getProducts, type Product } from "@/lib/api/products";
import { API_URL } from "@/lib/config";

const brandLink =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-brand px-6 text-sm font-semibold text-brand-foreground shadow-[0_0_40px_-8px_var(--brand)] transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";
const ghostLink =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg border border-white/25 px-6 text-sm font-medium text-ink-foreground transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";
const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL?.replace(/\/$/, "")}/${path.replace(/^\//, "")}`);
const money = (price: string) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(price));

/** Placeholder kit in the brand colours (shown when there's no product photo). */
function JerseyArtwork() {
  return (
    <svg viewBox="0 0 400 440" fill="none" className="h-full w-full drop-shadow-2xl" aria-hidden="true">
      <defs>
        <linearGradient id="kit" x1="100" y1="60" x2="320" y2="380" gradientUnits="userSpaceOnUse">
          <stop stopColor="#24375f" />
          <stop offset="1" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <ellipse cx="200" cy="404" rx="120" ry="12" fill="#000" opacity=".35" />
      <path d="M145 52 96 74 32 155 101 198 127 167 117 381Q200 395 283 381L273 167 299 198 368 155 304 74 255 52Q200 95 145 52Z" fill="url(#kit)" stroke="#3b4f7a" />
      <path d="M145 52Q200 102 255 52L241 84Q200 118 159 84Z" fill="#c6f432" />
      <path d="M32 155l69 43 7-20-62-37zM368 155l-69 43-7-20 62-37z" fill="#c6f432" />
      <path d="M150 120 250 330" stroke="#c6f432" strokeWidth="30" opacity=".14" />
      <text x="200" y="159" textAnchor="middle" fill="#c6f432" fontSize="11" fontFamily="sans-serif" letterSpacing="5">LAKOH</text>
      <text x="200" y="277" textAnchor="middle" fill="#f1f5f9" fontSize="108" fontFamily="sans-serif" fontWeight="800" letterSpacing="-8">10</text>
    </svg>
  );
}

const WAYS = [
  { icon: Shirt, title: "Find your next kit", text: "Explore the jersey collection", href: "/products" },
  { icon: SlidersHorizontal, title: "Make it your own", text: "Design your team kit in 3D", href: "/jersey-designer" },
  { icon: CalendarDays, title: "Take it to the pitch", text: "Book your next football session", href: "/facilities" },
];

const FEATURES = [
  { icon: Layers3, title: "Your team, your way", text: "Explore jerseys and personalize your team kit." },
  { icon: Package, title: "From browse to checkout", text: "Choose your size and keep track of your orders." },
  { icon: MapPin, title: "A place to play", text: "Find availability and manage football bookings online." },
];

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await getProducts();
        if (!Array.isArray(result.data)) throw new Error("Unable to load the collection.");
        if (active) setProducts(result.data.slice(0, 4));
      } catch {
        if (active) setError("The collection couldn’t be loaded. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refresh]);
  const hero = products.find((product) => product.image);

  return (
    <main>
      {/* Hero */}
      <section className="bg-stadium relative overflow-hidden">
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-6 py-14 sm:px-12 sm:py-20 lg:grid-cols-[1.1fr_1fr] xl:px-20">
          <div>
            <p className="mb-7 inline-flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[.2em] text-brand">
              <Sparkles className="size-3.5" /> The Lakoh Sport collection
            </p>
            <h1 className="text-display text-[clamp(3.6rem,8.5vw,8rem)] font-extrabold">
              Your game.
              <br />
              <span className="text-brand">Your identity.</span>
            </h1>
            <p className="mt-7 max-w-md text-base leading-7 text-ink-muted">
              Jerseys that bring your team together. Design your own kit in 3D, then book a pitch to wear it. Everything starts with your
              next game.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/jersey-designer" className={brandLink}>
                Design your kit <ArrowUpRight className="size-4" />
              </Link>
              <Link href="/products" className={ghostLink}>
                Shop jerseys
              </Link>
            </div>
            <dl className="mt-12 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[
                { icon: Box, label: "Live 3D", text: "preview" },
                { icon: Users, label: "Names", text: "& numbers" },
                { icon: CalendarDays, label: "Pitch", text: "booking" },
              ].map((item) => (
                <div key={item.label}>
                  <item.icon className="mb-2 size-5 text-brand" />
                  <dt className="font-heading text-lg font-bold uppercase leading-none">{item.label}</dt>
                  <dd className="text-xs text-ink-muted">{item.text}</dd>
                </div>
              ))}
            </dl>
            <a href="#collection" className="mt-10 inline-flex w-fit items-center gap-2 text-xs text-ink-muted hover:text-ink-foreground">
              <ArrowDown className="size-3.5" />
              Explore the collection
            </a>
          </div>

          <div className="relative flex min-h-[400px] items-center justify-center sm:min-h-[520px]">
            <div aria-hidden className="absolute size-[min(88vw,520px)] rounded-full border border-white/10" />
            <div aria-hidden className="absolute size-[min(70vw,400px)] rounded-full bg-brand/15 blur-3xl" />
            <span aria-hidden className="pointer-events-none absolute -right-4 top-0 font-heading text-[180px] font-extrabold leading-none text-white/[.04] sm:text-[280px]">
              LS
            </span>
            <div className="relative flex w-full max-w-[400px] flex-col items-center gap-4">
            {hero?.image ? (
              // Product photos usually have a white background: show them on a white card.
              <div className="relative aspect-square w-full rotate-2 overflow-hidden rounded-3xl bg-white shadow-2xl shadow-black/50 ring-4 ring-brand/80 transition-transform duration-500 hover:rotate-0">
                <Image src={imageUrl(hero.image)} alt={hero.name} fill priority unoptimized sizes="(max-width: 1024px) 85vw, 400px" className="object-contain p-6" />
              </div>
            ) : (
              <div className="relative h-[340px] w-full sm:h-[440px]">
                <JerseyArtwork />
              </div>
            )}
            <Link
              href={hero ? `/products/${hero.id}` : "/jersey-designer"}
              className="flex w-[min(100%,340px)] items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur transition-colors hover:bg-white/10"
            >
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[.18em] text-brand">{hero ? "From the collection" : "Made for your team"}</p>
                <p className="mt-0.5 truncate text-sm font-semibold">{hero?.name || "A kit with your identity."}</p>
              </div>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground">
                <ArrowUpRight className="size-4" />
              </span>
            </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Ways to shop */}
      <section aria-label="Ways to shop" className="relative z-10 mx-auto -mt-8 w-full max-w-7xl px-4 lg:px-8">
        <div className="grid gap-3 md:grid-cols-3">
          {WAYS.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="group flex items-center gap-4 rounded-xl border bg-card p-5 shadow-lg shadow-ink/5 transition-all hover:-translate-y-0.5 hover:border-brand-strong/40 hover:shadow-xl"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-ink text-brand">
                <item.icon className="size-5" />
              </span>
              <div className="flex-1">
                <h2 className="font-heading text-lg font-bold uppercase leading-tight">{item.title}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{item.text}</p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
            </Link>
          ))}
        </div>
      </section>

      {/* Collection */}
      <section id="collection" className="mx-auto w-full max-w-7xl scroll-mt-24 px-6 py-16 sm:py-24 lg:px-8">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.24em] text-brand-strong">The jersey edit</p>
            <h2 className="text-display text-5xl font-extrabold sm:text-6xl">Find your match.</h2>
          </div>
          <Link href="/products" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-ink hover:text-ink-foreground">
            Shop the collection <ArrowUpRight className="size-4" />
          </Link>
        </div>
        {error ? (
          <div role="alert" className="rounded-xl border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">{error}</p>
            <button
              type="button"
              className="mt-4 border-b border-foreground pb-1 text-sm"
              onClick={() => {
                setError("");
                setLoading(true);
                setRefresh((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div role="status" className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="animate-pulse">
                <div className="aspect-[4/5] rounded-xl bg-muted" />
                <div className="mt-4 h-3 w-2/3 rounded bg-muted" />
                <div className="mt-3 h-3 w-1/3 rounded bg-muted" />
              </div>
            ))}
            <span className="sr-only">Loading jerseys...</span>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border bg-card px-6 py-14 text-center">
            <Shirt className="mx-auto mb-4 size-9 stroke-1 text-muted-foreground" />
            <p className="font-medium">Your next kit is on its way.</p>
            <p className="mt-2 text-sm text-muted-foreground">Check back for jerseys or start creating your own.</p>
            <Link href="/jersey-designer" className="mt-5 inline-flex items-center gap-2 text-sm underline underline-offset-4">
              Customize a jersey <ArrowUpRight className="size-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-4">
            {products.map((product) => (
              <Link key={product.id} href={`/products/${product.id}`} className="group min-w-0">
                <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-card to-secondary">
                  {product.image ? (
                    <Image
                      src={imageUrl(product.image)}
                      alt={product.name}
                      fill
                      unoptimized
                      sizes="(max-width: 1024px) 45vw, 290px"
                      className="object-contain p-4 transition-transform duration-500 group-hover:scale-105 sm:p-6"
                    />
                  ) : (
                    <Shirt className="size-20 stroke-[.7] text-muted-foreground/50" />
                  )}
                  <span className="absolute bottom-3 right-3 flex size-9 items-center justify-center rounded-full bg-ink text-ink-foreground transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
                    <ArrowUpRight className="size-4" />
                  </span>
                </div>
                <div className="mt-4 flex flex-col justify-between gap-1 sm:flex-row sm:gap-3">
                  <h3 className="text-sm font-medium group-hover:underline group-hover:underline-offset-4">{product.name}</h3>
                  <p className="shrink-0 text-sm font-bold">{money(product.price)}</p>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">Teamwear / Jersey</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Promos */}
      <section className="mx-auto grid w-full max-w-7xl gap-5 px-6 pb-16 sm:pb-24 lg:grid-cols-[1.15fr_1fr] lg:px-8">
        <div className="bg-stadium relative isolate overflow-hidden rounded-2xl p-7 sm:p-10">
          <div className="relative z-10 max-w-[280px]">
            <p className="text-[11px] font-semibold uppercase tracking-[.22em] text-brand">Designed by you</p>
            <h2 className="text-display mt-5 text-5xl font-extrabold sm:text-6xl">
              One team.
              <br />
              <span className="text-brand">Your design.</span>
            </h2>
            <p className="mt-5 max-w-[240px] text-sm leading-6 text-ink-muted">
              Your colours. Your name. Your number. Build a jersey that belongs to your team.
            </p>
            <Link href="/jersey-designer" className={`${brandLink} mt-7 min-h-11 text-xs`}>
              Start customizing <ArrowUpRight className="size-4" />
            </Link>
          </div>
          <div className="pointer-events-none absolute -right-16 bottom-0 h-[320px] w-[290px] rotate-12 opacity-40 sm:-right-6 sm:h-[380px] sm:w-[330px] sm:opacity-90">
            <JerseyArtwork />
          </div>
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-brand p-7 text-brand-foreground sm:p-10">
          {/* Pitch markings */}
          <div aria-hidden className="absolute -right-20 -top-12 h-80 w-64 rotate-[-20deg] border-2 border-ink/15">
            <div className="absolute inset-4 border-2 border-ink/15" />
            <div className="absolute inset-x-4 top-1/2 border-t-2 border-ink/15" />
            <div className="absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink/15" />
          </div>
          <div className="relative">
            <p className="text-[11px] font-semibold uppercase tracking-[.22em] text-ink/70">Beyond the jersey</p>
            <h2 className="text-display mt-5 text-5xl font-extrabold sm:text-6xl">
              Less planning.
              <br />
              More playing.
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-ink/75">Find your football pitch, choose a time and get the team together.</p>
            <Link
              href="/facilities"
              className="mt-7 inline-flex min-h-11 items-center gap-2.5 rounded-lg bg-ink px-6 text-xs font-semibold text-ink-foreground transition-colors hover:bg-ink/85"
            >
              Book a football pitch <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-t bg-card">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-3 lg:px-8">
          {FEATURES.map((item) => (
            <div className="flex items-start gap-4" key={item.title}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/20 text-brand-strong">
                <item.icon className="size-5" />
              </span>
              <div>
                <h3 className="font-heading text-lg font-bold uppercase">{item.title}</h3>
                <p className="mt-1 max-w-xs text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
