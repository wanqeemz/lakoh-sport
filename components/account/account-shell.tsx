"use client";
// KERANGKA AKAUN PELANGGAN: menu sisi profil, avatar, log keluar dan panel kandungan.

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CalendarDays, Heart, KeyRound, LogOut, Package, Pencil, Shirt, Star, UserRound } from "lucide-react";

import { assetUrl } from "@/lib/custom-jersey";
import { cn } from "@/lib/utils";
import { signOutCustomer } from "@/lib/customer-session";

/**
 * "My Account" area, laid out like a marketplace account page: a sidebar with
 * the customer's profile, purchases and bookings, and the selected page beside it.
 */

export type StoredCustomer = { name?: string; email?: string; avatarUrl?: string | null };

export const PROFILE_EVENT = "customer-profile-updated";

/** Remember the signed-in customer's profile in this browser and tell the header and sidebar. */
// Simpan maklumat pelanggan dalam pelayar (untuk paparan nama/avatar).
export function storeCustomer(customer: StoredCustomer) {
  try {
    localStorage.setItem("customer", JSON.stringify(customer));
  } catch {}
  window.dispatchEvent(new Event(PROFILE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(PROFILE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PROFILE_EVENT, onChange);
  };
}
const readCustomer = () => {
  try {
    return localStorage.getItem("customer") ?? "";
  } catch {
    return "";
  }
};

export function initialsOf(name: string | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2) ?? "LS").toUpperCase();
}

/** The signed-in customer saved in this browser (updates live when the profile changes). */
// Hook: baca maklumat pelanggan yang disimpan.
export function useStoredCustomer(): StoredCustomer {
  const raw = useSyncExternalStore(subscribe, readCustomer, () => "");
  return useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as StoredCustomer) : {};
    } catch {
      return {};
    }
  }, [raw]);
}

/** Profile picture, or the customer's initials when there is none. */
// Gambar profil pelanggan (atau huruf awal nama).
export function CustomerAvatar({
  name,
  avatarUrl,
  className,
  textClassName,
}: {
  name?: string;
  avatarUrl?: string | null;
  className?: string;
  textClassName?: string;
}) {
  const src = assetUrl(avatarUrl);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink font-heading font-extrabold text-brand",
        className
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span className={textClassName}>{initialsOf(name)}</span>
      )}
    </span>
  );
}

const GROUPS = [
  {
    title: "My Account",
    icon: UserRound,
    links: [
      { href: "/profile", label: "Profile", icon: UserRound },
      { href: "/profile/password", label: "Password & Security", icon: KeyRound },
      { href: "/profile/notifications", label: "Notifications", icon: Bell },
      { href: "/profile/review", label: "My Reviews", icon: Star },
    ],
  },
  {
    title: "My Purchase",
    icon: Package,
    links: [
      { href: "/profile/orders", label: "My Orders", icon: Package },
      { href: "/profile/designs", label: "My Designs", icon: Shirt },
      { href: "/profile/wishlist", label: "Wishlist", icon: Heart },
    ],
  },
  { title: "My Bookings", icon: CalendarDays, links: [{ href: "/profile/bookings", label: "Pitch Bookings", icon: CalendarDays }] },
];
const ALL_LINKS = GROUPS.flatMap((group) => group.links);

// Susun atur halaman akaun dengan menu sisi.
export function AccountShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const customer = useStoredCustomer();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("customerToken")) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname + window.location.search)}`);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- login state lives in localStorage
    setAllowed(true);
  }, [pathname, router]);

  // Log keluar pelanggan.
  function logout() {
    signOutCustomer();
    window.location.href = "/";
  }

  const isActive = (href: string) => (href === "/profile" ? pathname === "/profile" : pathname.startsWith(href));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8 lg:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 border-b pb-5">
            <CustomerAvatar name={customer.name} avatarUrl={customer.avatarUrl} className="size-12 text-lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{customer.name || "My account"}</p>
              <Link href="/profile" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <Pencil className="size-3" /> Edit profile
              </Link>
            </div>
          </div>

          {/* Desktop menu */}
          <nav aria-label="My account" className="hidden space-y-5 lg:block">
            {GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
                  <group.icon className="size-4 text-brand-strong" /> {group.title}
                </p>
                <div className="ml-6 flex flex-col">
                  {group.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={isActive(link.href) ? "page" : undefined}
                      className={cn(
                        "rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                        isActive(link.href) && "bg-brand/25 font-semibold text-foreground"
                      )}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <button type="button" onClick={logout} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive">
              <LogOut className="size-4" /> Log out
            </button>
          </nav>

          {/* Mobile menu */}
          <nav aria-label="My account" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
            {ALL_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-sm",
                  isActive(link.href) && "border-ink bg-ink text-ink-foreground"
                )}
              >
                <link.icon className="size-4" /> {link.label}
              </Link>
            ))}
          </nav>
        </aside>

        {/* Page */}
        <section className="min-w-0">{allowed ? children : <div className="h-64 animate-pulse rounded-2xl border bg-card" />}</section>
      </div>
    </main>
  );
}

/** Error or success message under a form. */
export function Feedback({ error, success }: { error: string; success: string }) {
  return error ? (
    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
      {error}
    </p>
  ) : success ? (
    <p role="status" className="rounded-lg border border-brand-strong/30 bg-brand/15 p-3 text-sm">
      {success}
    </p>
  ) : null;
}

/** White panel with a title row, used by every account page. */
// Panel kandungan bertajuk untuk setiap halaman akaun.
export function AccountPanel({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-7 sm:py-5">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="p-5 sm:p-7">{children}</div>
    </div>
  );
}
