// HALAMAN TENTANG KAMI: maklumat syarikat dan empat lokasi Lakoh (dengan Google Maps).
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  Box,
  CalendarDays,
  Check,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Palette,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { BrandTicker } from "@/components/layout/brand-ticker";
import { SocialIcons } from "@/components/layout/social-icons";
import { Reveal } from "@/components/motion/reveal";
import { API_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "About Us | Lakoh Sport",
  description:
    "Lakoh Sport Warehouse, Lakoh Outlet at AEON Kota Bharu, Lakoh Arena and Lakoh Sport Sublimation: sportswear, custom team jerseys and a football pitch in Kelantan.",
};

type StoreDetails = { name: string; address: string | null; phone: string | null; email: string | null; website: string | null };

/** Contact details from Office > Settings > Company details (cached for 5 minutes). */
// Dapatkan maklumat syarikat dari backend.
async function getStoreDetails(): Promise<StoreDetails | null> {
  try {
    const response = await fetch(`${API_URL}/api/company`, { next: { revalidate: 300 } });
    if (!response.ok) return null;
    const result = await response.json();
    return result?.success ? (result.data as StoreDetails) : null;
  } catch {
    // API not reachable: the page is still shown, without the contact details.
    return null;
  }
}

/** The three sides of Lakoh: shopping, playing and making kits. */
const PILLARS: { icon: LucideIcon; label: string; text: string; places: string }[] = [
  { icon: ShoppingBag, label: "Shop", text: "Jerseys, sportswear and accessories, in store and online.", places: "Warehouse · Outlet" },
  { icon: CalendarDays, label: "Play", text: "Our own football pitch, booked by the hour.", places: "Arena" },
  { icon: Palette, label: "Create", text: "Full-colour custom jerseys made for your team.", places: "Sublimation" },
];

type Venue = {
  id: string;
  pillar: string;
  name: [string, string];
  tagline: string;
  location?: string;
  image: string;
  alt: string;
  /** Tall photos get a portrait frame, wide ones a landscape frame. */
  shape: "portrait" | "landscape";
  text: string;
  highlights: string[];
  /** Google Maps link for directions. */
  mapUrl?: string;
  cta: { href: string; label: string };
  extra?: { href: string; label: string };
};

const VENUES: Venue[] = [
  {
    id: "warehouse",
    pillar: "Shop",
    name: ["Lakoh Sport", "Warehouse"],
    tagline: "Our flagship sports boutique",
    image: "/images/about/lakoh-warehouse-hd.webp",
    alt: "The front of the Lakoh Sport Warehouse store under its jersey billboards",
    shape: "landscape",
    text: "Our biggest store and one of the largest suppliers of ready-made jerseys in Kelantan, with more than 500 jerseys to choose from. Walk in, try the sizes and have names, numbers, logos and sponsors printed on your jersey.",
    mapUrl: "https://share.google/1EXGixIsCFinkYPPS",
    highlights: ["500+ jersey choices", "Name, number & logo printing", "Team orders"],
    cta: { href: "/products", label: "Shop online" },
  },
  {
    id: "outlet",
    pillar: "Shop",
    name: ["Lakoh", "Outlet"],
    tagline: "Lakoh in the mall",
    location: "AEON Mall Kota Bharu",
    image: "/images/about/lakoh-outlet-hd.webp",
    alt: "The Lakoh Outlet store inside AEON Mall Kota Bharu",
    shape: "portrait",
    text: "Our boutique inside AEON Kota Bharu. Drop by while you shop to see the latest jerseys up close and pick up sportswear for the whole family.",
    mapUrl: "https://www.google.com/maps/search/?api=1&query=AEON+Mall+Kota+Bharu",
    highlights: ["Inside AEON Kota Bharu", "Latest jerseys", "Kids & adult sizes"],
    cta: { href: "/products", label: "See the collection" },
  },
  {
    id: "arena",
    pillar: "Play",
    name: ["Lakoh", "Arena"],
    tagline: "Padang bola · our football pitch",
    image: "/images/about/lakoh-arena-hd.webp",
    alt: "The Lakoh Arena pitch at night, with the Lakoh Arena board, the shop and the city lights behind",
    shape: "portrait",
    text: "Our own football pitch with artificial turf and floodlights for evening games. Check the free slots, book your hours online, pay by card or QR e-wallet and just show up to play.",
    mapUrl: "https://share.google/2TawMacAgTPbKOtAw",
    highlights: ["Artificial turf", "Floodlit evening games", "Book & pay online"],
    cta: { href: "/facilities", label: "Book the pitch" },
    extra: { href: "https://www.tiktok.com/@lakoharena7s", label: "@lakoharena7s on TikTok" },
  },
  {
    id: "sublimation",
    pillar: "Create",
    name: ["Lakoh Sport", "Sublimation"],
    tagline: "Where custom kits are made",
    image: "/images/about/lakoh-sublimation-hd.webp",
    alt: "The Lakoh Sport Sublimation workshop",
    shape: "landscape",
    text: "Our sublimation workshop prints full-colour team jerseys. The kits you design in our 3D designer are produced here, with every player's name, number and size.",
    mapUrl: "https://share.google/NExHvjEm0czDw2wxH",
    highlights: ["Full sublimation print", "Bulk team orders", "From 3D design to jersey"],
    cta: { href: "/jersey-designer", label: "Design your kit" },
  },
];

const PROMISES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Box, title: "See it before it's made", text: "The 3D preview shows your colours, logos, names and numbers before we print." },
  { icon: ShieldCheck, title: "Secure payment", text: "Card and QR e-wallet payments go through Stripe. We never see your card details." },
  { icon: Truck, title: "Delivery across Malaysia", text: "Follow every order from payment to production, shipping and delivery." },
  { icon: MessageCircle, title: "Real people to talk to", text: "Ask about an order, a custom kit or a booking in the chat, and our team replies." },
];


// Komponen utama halaman About.
export default async function AboutPage() {
  const store = await getStoreDetails();
  const contacts = [
    store?.address && { icon: MapPin, label: "Address", value: store.address },
    store?.phone && { icon: Phone, label: "Phone", value: store.phone, href: `tel:${store.phone.replace(/[^\d+]/g, "")}` },
    store?.email && { icon: Mail, label: "Email", value: store.email, href: `mailto:${store.email}` },
    store?.website && {
      icon: Globe,
      label: "Website",
      value: store.website.replace(/^https?:\/\//, ""),
      href: /^https?:\/\//.test(store.website) ? store.website : `https://${store.website}`,
    },
  ].filter(Boolean) as { icon: LucideIcon; label: string; value: string; href?: string }[];

  return (
    <main className="w-full overflow-x-clip">
      {/* Hero: headline and a collage of the four places */}
      <section data-reveal-skip className="bg-stadium relative isolate overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-16 sm:py-24 lg:grid-cols-[1.05fr_1fr] lg:px-8">
          <div className="animate-in fade-in slide-in-from-bottom-6 duration-700">
            <p className="mb-6 flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
              <span aria-hidden className="h-[3px] w-10 bg-brand" />
              About Lakoh
            </p>
            <h1 className="text-display text-[clamp(3.2rem,7vw,6.5rem)] font-extrabold">
              One name.
              <span className="block text-brand">Four homes</span>
              of the game.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-ink-muted">
              Lakoh is a Kelantan sports brand that kits out players and teams and gives them a place to play. From our stores and our
              sublimation workshop to our own football pitch, everything is built around your game.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              {VENUES.map((venue) => (
                <a
                  key={venue.id}
                  href={`#${venue.id}`}
                  className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink-foreground/90 transition-colors hover:border-brand hover:text-brand"
                >
                  {venue.name[1]}
                </a>
              ))}
            </div>
          </div>

          {/* Collage */}
          <div aria-hidden className="relative mx-auto h-[420px] w-full max-w-[520px] sm:h-[520px]">
            <div className="absolute left-0 top-6 h-[62%] w-[46%] -rotate-3 overflow-hidden rounded-2xl shadow-2xl ring-4 ring-white/10 animate-in fade-in zoom-in-95 duration-700">
              <Image src="/images/about/lakoh-arena-hd.webp" alt="" fill loading="eager" fetchPriority="high" sizes="260px" className="object-cover object-bottom" />
            </div>
            <div className="absolute right-0 top-0 h-[48%] w-[56%] rotate-2 overflow-hidden rounded-2xl shadow-2xl ring-4 ring-white/10 animate-in fade-in zoom-in-95 duration-700 [animation-delay:120ms] fill-mode-backwards">
              <Image src="/images/about/lakoh-sublimation-hd.webp" alt="" fill loading="eager" fetchPriority="high" sizes="300px" className="object-cover" />
            </div>
            <div className="absolute bottom-0 left-[14%] h-[40%] w-[38%] rotate-2 overflow-hidden rounded-2xl shadow-2xl ring-4 ring-white/10 animate-in fade-in zoom-in-95 duration-700 [animation-delay:240ms] fill-mode-backwards">
              <Image src="/images/about/lakoh-outlet-hd.webp" alt="" fill sizes="220px" className="object-cover" />
            </div>
            <div className="absolute bottom-6 right-[4%] h-[46%] w-[40%] -rotate-2 overflow-hidden rounded-2xl shadow-2xl ring-4 ring-white/10 animate-in fade-in zoom-in-95 duration-700 [animation-delay:360ms] fill-mode-backwards">
              <Image src="/images/about/lakoh-warehouse-hd.webp" alt="" fill sizes="220px" className="object-cover object-[30%_center]" />
            </div>
            <div className="absolute left-1/2 top-1/2 flex size-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-brand text-brand-foreground shadow-xl ring-8 ring-ink sm:size-28">
              <span className="text-display text-4xl font-extrabold sm:text-5xl">4</span>
              <span className="text-[10px] font-bold uppercase tracking-widest">places</span>
            </div>
          </div>
        </div>
      </section>

      {/* Ticker */}
      <BrandTicker />

      {/* Shop · Play · Create */}
      <section className="mx-auto w-full max-w-7xl px-6 py-16 sm:py-24 lg:px-8">
        <Reveal className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand-strong">Our story</p>
            <h2 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">Shop. Play. Create.</h2>
          </div>
          <p className="leading-7 text-muted-foreground">
            Lakoh started with jerseys and grew with the teams that wear them. Today it covers three sides of the game: stores where you
            can find your kit, a workshop that prints custom jerseys for whole squads, and a pitch where those squads play. This website
            brings them together, so you can shop, design and book with one account.
          </p>
        </Reveal>
        <Reveal className="mt-12 grid gap-4 md:grid-cols-3" stagger=":scope > div" y={24}>
          {PILLARS.map((pillar, index) => (
            <div key={pillar.label} className="relative overflow-hidden rounded-2xl border bg-card p-7 shadow-sm">
              <span aria-hidden className="text-display absolute -right-2 -top-4 text-[7rem] font-extrabold text-foreground/[.04]">
                0{index + 1}
              </span>
              <span className="flex size-12 items-center justify-center rounded-xl bg-ink text-brand">
                <pillar.icon className="size-6" />
              </span>
              <h3 className="text-display mt-5 text-4xl font-extrabold">{pillar.label}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{pillar.text}</p>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-brand-strong">{pillar.places}</p>
            </div>
          ))}
        </Reveal>
      </section>

      {/* The four places */}
      <section className="bg-ink text-ink-foreground">
        <div className="mx-auto w-full max-w-7xl px-6 py-16 sm:py-24 lg:px-8">
          <Reveal className="mb-14 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand">The Lakoh family</p>
            <h2 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">Come and see us.</h2>
          </Reveal>

          <div className="space-y-20 sm:space-y-28">
            {VENUES.map((venue, index) => {
              const flip = index % 2 === 1;
              return (
                <article key={venue.id} id={venue.id} className="grid scroll-mt-24 items-center gap-10 lg:grid-cols-2 lg:gap-16">
                  <Reveal y={48} className={flip ? "lg:order-2" : undefined}>
                    <div className={`group relative ${venue.shape === "portrait" ? "mx-auto max-w-md" : ""}`}>
                      <div
                        aria-hidden
                        className={`absolute -inset-3 rounded-[2rem] border border-brand/30 ${flip ? "-rotate-2" : "rotate-2"} transition-transform duration-500 group-hover:rotate-0`}
                      />
                      <div
                        className={`relative overflow-hidden rounded-3xl bg-white/5 ${
                          venue.shape === "portrait" ? "aspect-[4/5]" : "aspect-[4/3]"
                        }`}
                      >
                        <Image
                          src={venue.image}
                          alt={venue.alt}
                          fill
                          sizes="(min-width: 1024px) 560px, 100vw"
                          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
                        />
                        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/80 to-transparent" />
                        <span className="absolute bottom-4 left-4 rounded-full bg-brand px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-brand-foreground">
                          {venue.pillar}
                        </span>
                      </div>
                    </div>
                  </Reveal>

                  <Reveal y={32} delay={0.1} className={flip ? "lg:order-1" : undefined}>
                    <p className="text-display text-7xl font-extrabold leading-none text-white/15">0{index + 1}</p>
                    <p className="mt-1 text-sm font-semibold uppercase tracking-[.18em] text-brand">{venue.tagline}</p>
                    <h3 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">
                      {venue.name[0]} <span className="text-brand">{venue.name[1]}</span>
                    </h3>
                    {venue.location && (
                      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-sm text-ink-foreground/90">
                        <MapPin className="size-4 text-brand" />
                        {venue.location}
                      </p>
                    )}
                    <p className="mt-5 max-w-lg leading-7 text-ink-muted">{venue.text}</p>
                    <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                      {venue.highlights.map((item) => (
                        <li key={item} className="flex items-center gap-2.5 text-sm">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand">
                            <Check className="size-3" />
                          </span>
                          {item}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                      <Link
                        href={venue.cta.href}
                        className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-bold uppercase tracking-wide text-brand-foreground transition-transform hover:-translate-y-0.5"
                      >
                        {venue.cta.label}
                        <ArrowUpRight className="size-4" />
                      </Link>
                      {venue.mapUrl && (
                        <a
                          href={venue.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Get directions to ${venue.name.join(" ")} (opens Google Maps)`}
                          className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-bold uppercase tracking-wide text-ink-foreground transition-colors hover:border-brand hover:text-brand"
                        >
                          <Navigation className="size-4" />
                          Get directions
                        </a>
                      )}
                      {venue.extra && (
                        <a
                          href={venue.extra.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-ink-muted underline-offset-4 hover:text-ink-foreground hover:underline"
                        >
                          {venue.extra.label}
                        </a>
                      )}
                    </div>
                  </Reveal>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Promises */}
      <section className="mx-auto w-full max-w-7xl px-6 py-16 sm:py-24 lg:px-8">
        <Reveal className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand-strong">Why teams choose us</p>
          <h2 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">Your kit, done right.</h2>
        </Reveal>
        <Reveal className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" stagger=":scope > div" y={24}>
          {PROMISES.map((item) => (
            <div key={item.title} className="rounded-2xl border bg-card p-6 shadow-sm">
              <item.icon className="size-7 text-brand-strong" />
              <h3 className="mt-4 font-heading text-xl font-bold uppercase leading-tight">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </Reveal>
      </section>

      {/* Contact */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
        <Reveal className="bg-stadium grid gap-10 rounded-3xl p-8 sm:p-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand">Get in touch</p>
            <h2 className="text-display mt-3 text-5xl font-extrabold">Let&apos;s talk kits.</h2>
            <p className="mt-4 max-w-md leading-7 text-ink-muted">
              Planning a team order, a tournament kit or a match at Lakoh Arena? Message us with the chat button at the bottom right, or
              follow us for our latest designs.
            </p>
            <SocialIcons className="mt-6" />
          </div>
          <div className="grid content-start gap-3">
            {contacts.length ? (
              contacts.map((item) => {
                const body = (
                  <>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand">
                      <item.icon className="size-5" />
                    </span>
                    <span>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{item.label}</span>
                      <span className="block whitespace-pre-line text-ink-foreground">{item.value}</span>
                    </span>
                  </>
                );
                const style = "flex items-start gap-4 rounded-xl border border-white/10 bg-white/5 p-4";
                return item.href ? (
                  <a key={item.label} href={item.href} className={`${style} transition-colors hover:border-brand/50`}>
                    {body}
                  </a>
                ) : (
                  <div key={item.label} className={style}>
                    {body}
                  </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/5 p-5 text-sm leading-6 text-ink-muted">
                Use the chat button to reach our team, or contact us with your order number from{" "}
                <Link href="/profile/orders" className="text-brand underline underline-offset-4">
                  My Orders
                </Link>
                .
              </div>
            )}
          </div>
        </Reveal>
      </section>
    </main>
  );
}
