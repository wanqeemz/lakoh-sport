"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, CalendarDays, ChevronRight, Layers3, MapPin, Package, Shirt, SlidersHorizontal } from "lucide-react";
import { getProducts, type Product } from "@/lib/api/products";
import { API_URL } from "@/lib/config";

const solidLink = "inline-flex min-h-12 items-center justify-center gap-3 bg-neutral-950 px-6 text-sm font-medium text-white transition-colors hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950";
const outlineLink = "inline-flex min-h-12 items-center justify-center gap-3 border border-neutral-300 px-6 text-sm font-medium transition-colors hover:border-neutral-950 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950";
const imageUrl = (path: string) => /^https?:\/\//.test(path) ? path : `${API_URL?.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
const money = (price: string) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(price));

function JerseyArtwork({ light = false }: { light?: boolean }) {
  return <svg viewBox="0 0 400 440" fill="none" className="h-full w-full" aria-hidden="true">
    <defs><linearGradient id={light ? "shirt-light" : "shirt-dark"} x1="100" y1="60" x2="320" y2="380" gradientUnits="userSpaceOnUse"><stop stopColor={light ? "#fff" : "#333"} /><stop offset="1" stopColor={light ? "#bdbdbd" : "#080808"} /></linearGradient></defs>
    <ellipse cx="200" cy="404" rx="120" ry="12" fill={light ? "#000" : "#999"} opacity=".13" />
    <path d="M145 52 96 74 32 155 101 198 127 167 117 381Q200 395 283 381L273 167 299 198 368 155 304 74 255 52Q200 95 145 52Z" fill={`url(#${light ? "shirt-light" : "shirt-dark"})`} stroke={light ? "#aaa" : "#555"} />
    <path d="M145 52Q200 102 255 52L241 84Q200 118 159 84Z" fill={light ? "#222" : "#e5e5e5"} />
    <path d="m98 77 29 90m175-90-29 90M44 143l66 40m181 0 65-40M127 368q73 12 146 0" stroke={light ? "#999" : "#777"} opacity=".6" />
    <path d="M166 114v227M235 114v227" stroke={light ? "#222" : "#fff"} strokeWidth="26" opacity={light ? ".08" : ".035"} />
    <text x="200" y="159" textAnchor="middle" fill={light ? "#222" : "#ddd"} fontSize="11" fontFamily="sans-serif" letterSpacing="5">LAKOH</text>
    <text x="200" y="277" textAnchor="middle" fill={light ? "#222" : "#eee"} fontSize="108" fontFamily="sans-serif" fontWeight="800" letterSpacing="-8">10</text>
  </svg>;
}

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
      } catch { if (active) setError("The collection couldn’t be loaded. Please try again."); }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, [refresh]);
  const hero = products.find(product => product.image);
  return <main className="bg-white text-neutral-950 selection:bg-neutral-950 selection:text-white">
    <div className="flex items-center justify-center gap-3 bg-neutral-950 px-4 py-2.5 text-center text-[10px] font-medium uppercase tracking-[.18em] text-neutral-200 sm:text-xs"><span>For the team. For the game.</span><span className="text-neutral-600">/</span><Link href="/jersey-designer" className="inline-flex items-center gap-2 hover:text-white">Make it yours <ArrowUpRight className="size-3" /></Link></div>

    <section className="mx-auto grid max-w-[1440px] lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-14 sm:px-12 sm:py-20 xl:px-20">
        <p className="mb-8 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.25em]"><span className="h-px w-8 bg-neutral-950" />The Lakoh Sport collection</p>
        <h1 className="text-[clamp(3.4rem,7.3vw,7.2rem)] font-black leading-[.92] tracking-[-.065em]">YOUR GAME.<br /><span className="text-neutral-400">YOUR</span><br />IDENTITY.</h1>
        <p className="mt-7 max-w-sm text-sm leading-7 text-neutral-500 sm:text-base">Jerseys that bring your team together. A pitch to make your mark. Everything starts with your next game.</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/products" className={solidLink}>Shop Jerseys <ArrowUpRight className="size-4" /></Link><Link href="/jersey-designer" className={outlineLink}>Customize Your Kit</Link></div>
        <a href="#collection" className="mt-10 inline-flex w-fit items-center gap-2 text-xs text-neutral-500 hover:text-neutral-950"><ArrowDown className="size-3.5" />Explore the collection</a>
      </div>
      <div className="relative isolate flex min-h-[430px] items-center justify-center overflow-hidden bg-[#eeeeee] px-10 pb-20 pt-10 sm:min-h-[560px] lg:min-h-[680px]">
        <span className="absolute left-6 top-6 text-[10px] font-medium uppercase tracking-[.2em] text-neutral-500 sm:left-10 sm:top-10">Built around your game</span>
        <span className="pointer-events-none absolute right-0 top-1/2 -z-10 -translate-y-1/2 text-[200px] font-black leading-none tracking-tighter text-white/70 sm:text-[300px]">LS</span>
        <div className="relative h-[340px] w-full max-w-[410px] sm:h-[440px]">{hero?.image ? <Image src={imageUrl(hero.image)} alt={hero.name} fill priority unoptimized sizes="(max-width: 1024px) 85vw, 410px" className="object-contain mix-blend-multiply grayscale" /> : <JerseyArtwork />}</div>
        <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between gap-4 border-t border-neutral-300 pt-4 sm:bottom-8 sm:left-10 sm:right-10"><div><p className="text-[10px] uppercase tracking-[.18em] text-neutral-500">{hero ? "From the collection" : "Made for your team"}</p><p className="mt-1 max-w-[230px] truncate text-sm font-semibold">{hero?.name || "A kit with your identity."}</p></div><Link href={hero ? `/products/${hero.id}` : "/jersey-designer"} aria-label={hero ? `Shop ${hero.name}` : "Customize your jersey"} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white transition-colors hover:bg-neutral-950 hover:text-white"><ArrowUpRight className="size-5" /></Link></div>
      </div>
    </section>

    <section aria-label="Ways to shop" className="border-y border-neutral-200"><div className="mx-auto grid max-w-7xl divide-y divide-neutral-200 md:grid-cols-3 md:divide-x md:divide-y-0">{[
      { icon: Shirt, title: "Find your next kit", text: "Explore the jersey collection", href: "/products" },
      { icon: SlidersHorizontal, title: "Make it your own", text: "Personalize your team’s identity", href: "/jersey-designer" },
      { icon: CalendarDays, title: "Take it to the pitch", text: "Book your next football session", href: "/facilities" },
    ].map(item => <Link key={item.title} href={item.href} className="group flex items-center gap-4 px-6 py-6 transition-colors hover:bg-neutral-50 sm:px-8"><item.icon className="size-6 shrink-0 stroke-[1.4]" /><div className="flex-1"><h2 className="text-sm font-semibold">{item.title}</h2><p className="mt-1 text-xs text-neutral-500">{item.text}</p></div><ChevronRight className="size-4 text-neutral-400 transition-transform group-hover:translate-x-1" /></Link>)}</div></section>

    <section id="collection" className="mx-auto max-w-7xl scroll-mt-24 px-6 py-16 sm:py-24 lg:px-8">
      <div className="mb-9 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 text-[10px] font-semibold uppercase tracking-[.24em] text-neutral-500">The jersey edit</p><h2 className="text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Find your match.</h2></div><Link href="/products" className="inline-flex items-center gap-3 border-b border-neutral-950 pb-1.5 text-xs font-medium">Shop the collection <ArrowUpRight className="size-4" /></Link></div>
      {error ? <div role="alert" className="border border-neutral-200 bg-neutral-50 p-8 text-center"><p className="text-sm text-neutral-500">{error}</p><button type="button" className="mt-4 border-b border-neutral-950 pb-1 text-sm" onClick={() => { setError(""); setLoading(true); setRefresh(value => value+1); }}>Try again</button></div> : loading ? <div role="status" className="grid grid-cols-2 gap-5 lg:grid-cols-4">{[0,1,2,3].map(item => <div key={item} className="animate-pulse"><div className="aspect-[4/5] bg-neutral-100" /><div className="mt-4 h-3 w-2/3 bg-neutral-100" /><div className="mt-3 h-3 w-1/3 bg-neutral-100" /></div>)}<span className="sr-only">Loading jerseys...</span></div> : products.length === 0 ? <div className="border border-neutral-200 bg-neutral-50 px-6 py-14 text-center"><Shirt className="mx-auto mb-4 size-9 stroke-1 text-neutral-400" /><p className="font-medium">Your next kit is on its way.</p><p className="mt-2 text-sm text-neutral-500">Check back for jerseys or start creating your own.</p><Link href="/jersey-designer" className="mt-5 inline-flex items-center gap-2 text-sm underline underline-offset-4">Customize a jersey <ArrowUpRight className="size-4" /></Link></div> : <div className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-4">{products.map(product => <Link key={product.id} href={`/products/${product.id}`} className="group min-w-0"><div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden bg-neutral-100">{product.image ? <Image src={imageUrl(product.image)} alt={product.name} fill unoptimized sizes="(max-width: 1024px) 45vw, 290px" className="object-contain p-4 transition-transform duration-500 group-hover:scale-105 sm:p-6" /> : <Shirt className="size-20 stroke-[.7] text-neutral-300" />}<span className="absolute bottom-3 right-3 flex size-9 items-center justify-center rounded-full bg-white transition-colors group-hover:bg-neutral-950 group-hover:text-white"><ArrowUpRight className="size-4" /></span></div><div className="mt-4 flex flex-col justify-between gap-1 sm:flex-row sm:gap-3"><h3 className="text-sm font-medium group-hover:underline group-hover:underline-offset-4">{product.name}</h3><p className="shrink-0 text-sm font-semibold">{money(product.price)}</p></div><p className="mt-1.5 text-xs text-neutral-500">Teamwear / Jersey</p></Link>)}</div>}
    </section>

    <section className="mx-auto grid max-w-7xl gap-5 px-6 pb-16 sm:pb-24 lg:grid-cols-[1.15fr_1fr] lg:px-8">
      <div className="relative isolate overflow-hidden bg-neutral-950 p-7 text-white sm:p-10"><div className="relative z-10 max-w-[260px]"><p className="text-[10px] font-medium uppercase tracking-[.22em] text-neutral-400">Designed by you</p><h2 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-[-.04em] sm:text-5xl">ONE TEAM.<br />YOUR DESIGN.</h2><p className="mt-5 max-w-[230px] text-sm leading-6 text-neutral-400">Your colours. Your name. Your number. Build a jersey that belongs to your team.</p><Link href="/jersey-designer" className="mt-7 inline-flex min-h-11 items-center gap-3 bg-white px-5 text-xs font-medium text-neutral-950 hover:bg-neutral-200">Start Customizing <ArrowUpRight className="size-4" /></Link></div><div className="pointer-events-none absolute -right-20 bottom-0 -z-0 h-[320px] w-[290px] rotate-12 opacity-20 sm:-right-8 sm:h-[380px] sm:w-[330px] sm:opacity-50"><JerseyArtwork light /></div></div>
      <div className="relative overflow-hidden border border-neutral-200 bg-neutral-100 p-7 sm:p-10"><div aria-hidden="true" className="absolute -right-20 -top-12 h-80 w-64 rotate-[-20deg] border border-neutral-300/60"><div className="absolute inset-4 border border-neutral-300/60" /><div className="absolute inset-x-4 top-1/2 border-t border-neutral-300/60" /><div className="absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-neutral-300/60" /></div><div className="relative"><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-neutral-500">Beyond the jersey</p><h2 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-[-.04em] sm:text-5xl">LESS PLANNING.<br />MORE PLAYING.</h2><p className="mt-5 max-w-xs text-sm leading-6 text-neutral-500">Find your football pitch, choose a time and get the team together.</p><Link href="/facilities" className={`${solidLink} mt-7 min-h-11 text-xs`}>Book a Football Pitch <ArrowUpRight className="size-4" /></Link></div></div>
    </section>

    <section className="border-y border-neutral-200 bg-neutral-50"><div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 sm:grid-cols-3 lg:px-8">{[{ icon: Layers3, title: "Your team, your way", text: "Explore jerseys and personalize your team kit." }, { icon: Package, title: "From browse to checkout", text: "Choose your size and keep track of your orders." }, { icon: MapPin, title: "A place to play", text: "Find availability and manage football bookings online." }].map(item => <div className="flex items-start gap-4" key={item.title}><item.icon className="mt-0.5 size-5 shrink-0 stroke-[1.4]" /><div><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-2 max-w-xs text-xs leading-6 text-neutral-500">{item.text}</p></div></div>)}</div></section>

    <footer className="mx-auto max-w-7xl px-6 pb-7 pt-12 lg:px-8"><div className="grid gap-10 pb-12 sm:grid-cols-[2fr_1fr_1fr]"><div><Link href="/" className="text-2xl font-black tracking-[-.05em]">LAKOH SPORT<span className="text-neutral-400">.</span></Link><p className="mt-4 max-w-xs text-sm leading-6 text-neutral-500">For the players. For the teams.<br />For the love of the game.</p></div><div><h3 className="text-[10px] font-semibold uppercase tracking-[.18em]">Explore</h3><div className="mt-5 flex flex-col items-start gap-3 text-sm text-neutral-500"><Link className="hover:text-black" href="/products">Shop Jerseys</Link><Link className="hover:text-black" href="/jersey-designer">Customize Your Kit</Link><Link className="hover:text-black" href="/facilities">Football Facilities</Link></div></div><div><h3 className="text-[10px] font-semibold uppercase tracking-[.18em]">Your Account</h3><div className="mt-5 flex flex-col items-start gap-3 text-sm text-neutral-500"><Link className="hover:text-black" href="/login">Sign In</Link><Link className="hover:text-black" href="/orders">My Orders</Link><Link className="hover:text-black" href="/bookings">My Bookings</Link></div></div></div><div className="flex flex-wrap justify-between gap-3 border-t border-neutral-200 pt-6 text-[10px] uppercase tracking-wider text-neutral-400"><p>LAKOH SPORT · YOUR GAME. YOUR IDENTITY.</p><span className="flex gap-4"><Link className="hover:text-black" href="/credits">Credits</Link><span>Malaysia / MYR</span></span></div></footer>
  </main>;
}
