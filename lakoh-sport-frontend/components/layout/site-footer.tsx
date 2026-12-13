// FOOTER KEDAI: pautan, maklumat hubungan dan media sosial.
import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { SocialIcons } from "@/components/layout/social-icons";
import { InstallAppButton } from "@/components/pwa/pwa-client";

const COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "/products", label: "Shop" },
      { href: "/jersey-designer", label: "Customize Your Kit" },
      { href: "/facilities", label: "Football Facilities" },
      { href: "/about", label: "About Us" },
    ],
  },
  {
    title: "Your Account",
    links: [
      { href: "/login", label: "Sign In" },
      { href: "/profile", label: "My Account" },
      { href: "/profile/orders", label: "My Orders" },
      { href: "/profile/bookings", label: "My Bookings" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-ink text-ink-foreground">
      <div className="mx-auto max-w-7xl px-6 pb-7 pt-14 lg:px-8">
        <div className="grid gap-10 pb-12 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Link href="/" aria-label="Lakoh Sport home" className="inline-block">
              <BrandLogo className="h-16" />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-ink-muted">
              For the players. For the teams.
              <br />
              For the love of the game.
            </p>
            <SocialIcons className="mt-5" />
            <InstallAppButton className="mt-5" />
          </div>
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-[.18em] text-brand">{column.title}</h3>
              <div className="mt-5 flex flex-col items-start gap-3 text-sm text-ink-muted">
                {column.links.map((link) => (
                  <Link key={link.href} className="transition-colors hover:text-ink-foreground" href={link.href}>
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t border-white/10 pt-6 text-[11px] uppercase tracking-wider text-ink-muted">
          <p>Lakoh Sport · Your game. Your identity.</p>
          <span className="flex gap-4">
            <Link className="hover:text-ink-foreground" href="/terms">
              Terms
            </Link>
            <Link className="hover:text-ink-foreground" href="/credits">
              Credits
            </Link>
            <span>Malaysia / MYR</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
