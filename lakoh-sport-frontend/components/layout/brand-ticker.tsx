// Jalur teks bergerak (ticker) dengan nama tempat Lakoh.
import Link from "next/link";

/** The four Lakoh places, each linking to its section on the About Us page. */
const PLACES = [
  { id: "warehouse", label: "Lakoh Sport Warehouse" },
  { id: "outlet", label: "Lakoh Outlet" },
  { id: "arena", label: "Lakoh Arena" },
  { id: "sublimation", label: "Lakoh Sport Sublimation" },
];

/**
 * Endless lime band with the names of the Lakoh places (used on Home and
 * About Us). The list is drawn twice and slides by half, so it never ends;
 * the second copy is hidden from screen readers and the keyboard.
 */
export function BrandTicker({ className = "" }: { className?: string }) {
  return (
    <div className={`overflow-hidden border-y border-black/10 bg-brand py-3 text-brand-foreground ${className}`}>
      <div className="animate-marquee flex w-max hover:[animation-play-state:paused]">
        {[0, 1].map((copy) => (
          <div key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center">
            {[...PLACES, ...PLACES].map((place, index) => (
              <span key={`${place.id}-${index}`} className="flex items-center font-heading text-lg font-bold uppercase tracking-wide">
                <Link
                  href={`/about#${place.id}`}
                  tabIndex={copy === 1 || index >= PLACES.length ? -1 : undefined}
                  className="px-6 hover:underline hover:underline-offset-4"
                >
                  {place.label}
                </Link>
                <span aria-hidden className="size-1.5 rotate-45 bg-brand-foreground" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
