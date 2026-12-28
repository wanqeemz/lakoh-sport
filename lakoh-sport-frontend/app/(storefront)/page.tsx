"use client";
// LAMAN UTAMA KEDAI: banner, produk terkini, cara membeli, ciri-ciri, perlawanan akan datang dan ulasan.

import { useEffect, useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Box,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Layers3,
  MapPin,
  Package,
  Shirt,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { CATEGORY_LABEL_ONE, getProducts, totalStock, type Product } from "@/lib/api/products";
import { BrandTicker } from "@/components/layout/brand-ticker";
import { HomeReviews } from "@/components/reviews/home-reviews";
import { UpcomingMatches } from "@/components/facilities/upcoming-matches";
import { DesignGallery } from "@/components/jersey/design-gallery";
import { motion } from "motion/react";
import { Reveal } from "@/components/motion/reveal";
import { MyRecentDesigns } from "@/components/jersey/my-recent-designs";
import { BOOKING_DAYS_AHEAD, MAX_BOOKING_HOURS } from "@/lib/api/facilities";
import { API_URL } from "@/lib/config";

const brandLink =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-brand px-6 text-sm font-semibold text-brand-foreground shadow-[0_0_40px_-8px_var(--brand)] transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";
const ghostLink =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg border border-white/25 px-6 text-sm font-medium text-ink-foreground transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";
// imageUrl: tukar laluan fail (contoh /uploads/products/a.png) kepada alamat penuh di server API.
const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL?.replace(/\/$/, "")}/${path.replace(/^\//, "")}`);
// money: format harga produk dalam RM.
const money = (price: string) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(price));

type Kit = { body: [string, string]; trim: string; ink: string; number: string };
const BRAND_KIT: Kit = { body: ["#24375f", "#0b1220"], trim: "#c6f432", ink: "#f1f5f9", number: "10" };

/** Flat jersey drawing in any colours (placeholder when there's no product photo, and the promo fan). */
// Lukisan jersi (SVG) untuk hiasan banner.
// KOMPONEN: JerseyArtwork - lukisan SVG jersi untuk bahagian hero laman utama (tanpa fail gambar).
function JerseyArtwork({ kit = BRAND_KIT, shadow = true }: { kit?: Kit; shadow?: boolean }) {
  const gradient = `kit-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 400 440" fill="none" className="h-full w-full drop-shadow-2xl" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="100" y1="60" x2="320" y2="380" gradientUnits="userSpaceOnUse">
          <stop stopColor={kit.body[0]} />
          <stop offset="1" stopColor={kit.body[1]} />
        </linearGradient>
      </defs>
      {shadow && <ellipse cx="200" cy="404" rx="120" ry="12" fill="#000" opacity=".35" />}
      <path d="M145 52 96 74 32 155 101 198 127 167 117 381Q200 395 283 381L273 167 299 198 368 155 304 74 255 52Q200 95 145 52Z" fill={`url(#${gradient})`} stroke="#000" strokeOpacity=".2" />
      <path d="M145 52Q200 102 255 52L241 84Q200 118 159 84Z" fill={kit.trim} />
      <path d="M32 155l69 43 7-20-62-37zM368 155l-69 43-7-20 62-37z" fill={kit.trim} />
      <path d="M150 120 250 330" stroke={kit.trim} strokeWidth="30" opacity=".14" />
      <text x="200" y="159" textAnchor="middle" fill={kit.trim} fontSize="11" fontFamily="sans-serif" letterSpacing="5">LAKOH</text>
      <text x="200" y="277" textAnchor="middle" fill={kit.ink} fontSize="108" fontFamily="sans-serif" fontWeight="800" letterSpacing="-8">{kit.number}</text>
    </svg>
  );
}

// Three kits fanned out in the "Designed by you" promo; they spread a little on hover.
const FAN: { kit: Kit; className: string }[] = [
  {
    kit: { body: ["#dc2626", "#7f1d1d"], trim: "#ffffff", ink: "#ffffff", number: "7" },
    className: "[transform:translateX(-103%)_rotate(-12deg)_scale(.84)] group-hover:[transform:translateX(-116%)_rotate(-16deg)_scale(.86)]",
  },
  {
    kit: { body: ["#f8fafc", "#cbd5e1"], trim: "#1d4ed8", ink: "#1e3a8a", number: "9" },
    className: "[transform:translateX(3%)_rotate(12deg)_scale(.84)] group-hover:[transform:translateX(16%)_rotate(16deg)_scale(.86)]",
  },
  {
    kit: BRAND_KIT,
    className: "z-10 [transform:translateX(-50%)] group-hover:[transform:translateX(-50%)_translateY(-14px)]",
  },
];
const SWATCHES = ["#c6f432", "#dc2626", "#1d4ed8", "#f8fafc", "#f59e0b", "#0b1220"];

const DESIGN_PERKS = [
  { icon: Box, label: "Live 3D preview" },
  { icon: Users, label: "Names & numbers" },
  { icon: Layers3, label: "Choice of fabrics" },
  { icon: FileSpreadsheet, label: "Import players from Excel" },
];

// Illustration only: what picking a time on the Facilities page looks like.
const SAMPLE_SLOTS = [
  { label: "6 PM", state: "free" },
  { label: "7 PM", state: "picked" },
  { label: "8 PM", state: "picked" },
  { label: "9 PM", state: "taken" },
] as const;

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

// Hero: each line rises in, one after another (Motion; skipped for "reduce motion").
const HERO_LIST = { hidden: {}, show: { transition: { staggerChildren: 0.11, delayChildren: 0.1 } } };
const HERO_ITEM = {
  hidden: { opacity: 0, y: 36 },
  show: { opacity: 1, y: 0, transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] as const } },
};

// Komponen utama laman utama.
/**
 * HALAMAN / (LAMAN UTAMA)
 * Bahagian: hero, pautan pantas, produk terkini, perlawanan akan datang (dari tempahan yang dibayar),
 *   designer 3D, tempahan padang, galeri reka bentuk yang diluluskan, dan ulasan terbaik.
 * Data diambil daripada endpoint awam (tanpa log masuk), jadi laman ini boleh dilihat oleh semua orang.
 */
export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  // Muat produk terkini dari backend semasa halaman dibuka.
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

  return (
    <main>
      {/* Hero */}
      <section data-reveal-skip className="relative isolate overflow-hidden bg-ink text-ink-foreground">
        {/* Night stadium photo; the player stays visible on the right. */}
        <Image
          src="/images/hero-stadium.webp"
          alt=""
          fill
          loading="eager"
          fetchPriority="high"
          sizes="100vw"
          className="pointer-events-none -z-20 object-cover object-[72%_center]"
        />
        {/* Keep the headline readable: dark on the left (all over on phones), fading out towards the player. */}
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/70 lg:bg-transparent lg:bg-gradient-to-r lg:from-ink lg:via-ink/70 lg:to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-ink/90 to-transparent" />
        <div className="mx-auto flex min-h-[600px] max-w-[1440px] items-center px-6 py-16 sm:px-12 sm:py-24 lg:min-h-[680px] xl:px-20">
          <motion.div className="max-w-2xl" variants={HERO_LIST} initial="hidden" animate="show">
            <motion.p variants={HERO_ITEM} className="mb-7 flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
              <span aria-hidden className="h-[3px] w-10 bg-brand" />
              Jerseys · Custom kits · Pitch booking
            </motion.p>
            <h1 className="text-display text-[clamp(3.6rem,8.5vw,8rem)] font-extrabold">
              <motion.span variants={HERO_ITEM} className="block">
                Your game.
              </motion.span>
              <motion.span variants={HERO_ITEM} className="block text-brand">
                Your identity.
              </motion.span>
            </h1>
            <motion.p variants={HERO_ITEM} className="mt-7 max-w-md text-base leading-7 text-ink-muted">
              Jerseys that bring your team together. Design your own kit in 3D, then book a pitch to wear it. Everything starts with your
              next game.
            </motion.p>
            <motion.div variants={HERO_ITEM} className="mt-9 flex flex-wrap gap-3">
              <Link href="/jersey-designer" className={brandLink}>
                Design your kit <ArrowUpRight className="size-4" />
              </Link>
              <Link href="/products" className={ghostLink}>
                Visit the shop
              </Link>
            </motion.div>
            <motion.dl variants={HERO_ITEM} className="mt-12 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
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
            </motion.dl>
            <motion.a variants={HERO_ITEM} href="#collection" className="mt-10 inline-flex w-fit items-center gap-2 text-xs text-ink-muted hover:text-ink-foreground">
              <ArrowDown className="size-3.5" />
              Explore the collection
            </motion.a>
          </motion.div>
        </div>
      </section>

      {/* Ways to shop */}
      <section aria-label="Ways to shop" className="relative z-10 mx-auto -mt-8 w-full max-w-7xl px-4 lg:px-8">
        <Reveal className="grid gap-3 md:grid-cols-3" stagger=":scope > a" y={24}>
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
        </Reveal>
      </section>

      {/* The four Lakoh places */}
      <BrandTicker className="mt-12 sm:mt-16" />

      {/* Upcoming matches: up top so customers see them (hidden when there are none) */}
      <UpcomingMatches />

      {/* Collection */}
      <section id="collection" className="mx-auto w-full max-w-7xl scroll-mt-24 px-6 py-16 sm:py-24 lg:px-8">
        <Reveal className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.24em] text-brand-strong">Shop the latest drops</p>
            <h2 className="text-display text-5xl font-extrabold sm:text-6xl">Find your match.</h2>
          </div>
          <Link href="/products" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-ink hover:text-ink-foreground">
            Go to Shop <ArrowUpRight className="size-4" />
          </Link>
        </Reveal>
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
          <Reveal className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4" stagger=":scope > a" watch={products.length}>
            {products.map((product, index) => {
              const soldOut = totalStock(product) === 0;
              return (
                <Link
                  key={product.id}
                  href={`/products/${product.id}`}
                  className="group relative flex min-w-0 flex-col overflow-hidden rounded-[1.75rem] border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-strong/50 hover:shadow-2xl hover:shadow-brand/15 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  {/* Photo stage: product photos have white backgrounds, so the stage stays light in both themes. */}
                  <div className="relative aspect-square overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#eef2f7_62%,#dde3ec_100%)]">
                    {product.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imageUrl(product.image)}
                        alt={product.name}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06] motion-reduce:transition-none"
                      />
                    ) : (
                      <Shirt className="absolute inset-0 m-auto size-20 stroke-[.7] text-ink/30" />
                    )}
                    <div aria-hidden className="absolute -right-12 -top-12 size-28 rotate-45 bg-brand transition-transform duration-500 group-hover:scale-125" />
                    <span aria-hidden className="absolute bottom-2 left-3 font-heading text-6xl font-extrabold leading-none text-white/25 mix-blend-overlay sm:text-7xl">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-foreground">
                      {CATEGORY_LABEL_ONE[product.category]}
                    </span>
                    {soldOut && (
                      <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Sold out</span>
                    )}
                  </div>
                  <div className="flex flex-1 items-end justify-between gap-2 p-4 sm:gap-3 sm:p-5">
                    <div className="min-w-0">
                      <h3 className="truncate font-heading text-lg font-bold uppercase leading-tight sm:text-xl">{product.name}</h3>
                      <p className="mt-1 text-sm font-semibold text-muted-foreground">{money(product.price)}</p>
                    </div>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-ink-foreground transition-all duration-300 group-hover:rotate-45 group-hover:bg-brand group-hover:text-brand-foreground dark:bg-white/10">
                      <ArrowUpRight className="size-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </Reveal>
        )}
      </section>

      {/* Promos */}
      {/* Signed-in customers: their latest saved designs */}
      <MyRecentDesigns />

      <Reveal as="section" className="mx-auto grid w-full max-w-7xl gap-5 px-4 pb-16 sm:px-6 sm:pb-24 lg:grid-cols-[1.15fr_1fr] lg:px-8" stagger=":scope > div" y={48}>
        {/* Custom jerseys */}
        <div className="group relative isolate flex min-h-[560px] flex-col overflow-hidden rounded-3xl bg-ink p-7 text-ink-foreground ring-1 ring-white/10 sm:p-10">
          <Image
            src="/images/custom-kit-bg.webp"
            alt=""
            fill
            // Served as-is: the file is already tuned (2560px, sharpened) and is drawn wider than the card.
            unoptimized
            className="-z-20 object-cover object-right transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
          />
          {/* Darken behind the text so it stays readable over the artwork. */}
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/80 via-ink/25 to-transparent" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-ink/60 to-transparent" />

          <div className="relative z-20 sm:max-w-[260px]">
            <p className="flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
              <span aria-hidden className="h-[3px] w-10 bg-brand" />
              Designed by you
            </p>
            <h2 className="text-display mt-5 text-5xl font-extrabold sm:text-6xl">
              One team.
              <br />
              <span className="text-brand">Your design.</span>
            </h2>
            <p className="mt-5 text-sm leading-6 text-ink-muted">
              Pick a style, your colours and fabric, then add every player&apos;s name and number. See it all live in 3D before you order.
            </p>
          </div>

          {/* Fanned kits + palette (decorative) */}
          <div
            aria-hidden
            className="pointer-events-none relative mx-auto mt-8 h-52 w-full max-w-[320px] sm:absolute sm:right-6 sm:top-28 sm:mt-0 sm:h-64 sm:w-[300px] lg:right-8"
          >
            {FAN.map(({ kit, className }) => (
              <div
                key={kit.number}
                className={`absolute bottom-0 left-1/2 h-full w-1/2 origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none ${className}`}
              >
                <JerseyArtwork kit={kit} shadow={false} />
              </div>
            ))}
            <div className="absolute -bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-ink/70 p-1.5 shadow-xl backdrop-blur">
              {SWATCHES.map((color, index) => (
                <span
                  key={color}
                  className={`size-5 rounded-full ring-1 ring-white/20 ${index === 0 ? "ring-2 ring-white ring-offset-2 ring-offset-ink" : ""}`}
                  style={{ background: color }}
                />
              ))}
            </div>
          </div>

          <div className="relative z-20 mt-auto pt-8">
            {/* Plain list (not boxes) so the only thing that looks clickable is the button. */}
            <ul className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs font-medium text-ink-foreground/90 sm:max-w-md">
              {DESIGN_PERKS.map((perk) => (
                <li key={perk.label} className="flex items-center gap-2">
                  <perk.icon className="size-4 shrink-0 text-brand" />
                  {perk.label}
                </li>
              ))}
            </ul>
            <Link href="/jersey-designer" className={`${brandLink} mt-6 min-h-11 text-xs`}>
              Start customizing <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>

        {/* Pitch booking */}
        <div className="group relative isolate flex min-h-[560px] flex-col overflow-hidden rounded-3xl bg-ink p-7 text-ink-foreground ring-1 ring-white/10 sm:p-10">
          <Image
            src="/images/arena-night.webp"
            alt=""
            fill
            // object-cover draws it about 1.8x wider than tall, so ask for a wide enough copy.
            sizes="(max-width: 640px) 1400px, 1200px"
            className="-z-20 object-cover object-[60%_center] transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
          />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-ink/90 via-ink/60 to-ink" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-brand/10 to-transparent" />

          <p className="flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
            <span aria-hidden className="h-[3px] w-10 bg-brand" />
            Lakoh Arena
          </p>
          <h2 className="text-display mt-5 text-5xl font-extrabold sm:text-6xl">
            Less planning.
            <br />
            <span className="text-brand">More playing.</span>
          </h2>
          <p className="mt-5 max-w-xs text-sm leading-6 text-ink-muted">Find your football pitch, choose a time and get the team together.</p>

          {/* What booking looks like (illustration) */}
          <div aria-hidden className="mt-8 max-w-sm rounded-2xl border border-white/15 bg-white/[.07] p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold">
                <Clock className="size-3.5 text-brand" /> Pick your time
              </span>
              <span className="text-ink-muted">1 – {MAX_BOOKING_HOURS} hours</span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {SAMPLE_SLOTS.map((slot) => (
                <span
                  key={slot.label}
                  className={
                    slot.state === "picked"
                      ? "rounded-lg bg-brand py-2 text-center text-xs font-bold text-brand-foreground shadow-[0_0_20px_-6px_var(--brand)]"
                      : slot.state === "taken"
                        ? "rounded-lg border border-white/10 py-2 text-center text-xs text-ink-muted/60 line-through"
                        : "rounded-lg border border-white/20 py-2 text-center text-xs font-medium"
                  }
                >
                  {slot.label}
                </span>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Check className="size-3.5 text-brand" /> 2 hours selected · pay online to confirm
            </p>
          </div>

          <div className="mt-auto pt-8">
            <dl className="grid grid-cols-3 gap-3 border-t border-white/15 pt-5">
              {[
                { value: `${BOOKING_DAYS_AHEAD} days`, label: "Book ahead" },
                { value: `1–${MAX_BOOKING_HOURS} hrs`, label: "Per booking" },
                { value: "Online", label: "Pay by card or QR" },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="sr-only">{item.label}</dt>
                  <dd className="font-heading text-2xl font-bold leading-none sm:text-3xl">{item.value}</dd>
                  <dd className="mt-1 text-[11px] uppercase tracking-wider text-ink-muted">{item.label}</dd>
                </div>
              ))}
            </dl>
            <Link href="/facilities" className={`${brandLink} mt-6 min-h-11 text-xs`}>
              Book a football pitch <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </Reveal>

      <DesignGallery />

      <HomeReviews />

      {/* Features */}
      <section className="border-t bg-card">
        <Reveal className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-3 lg:px-8" stagger=":scope > div" y={20}>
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
        </Reveal>
      </section>
    </main>
  );
}
