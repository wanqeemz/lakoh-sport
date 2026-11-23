"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, KeyRound, LogOut, Package, Pencil, UserRound } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * "My Account" area, laid out like a marketplace account page: a sidebar with
 * the customer's profile, purchases and bookings, and the selected page beside it.
 */

type StoredCustomer = { name?: string; email?: string };

const PROFILE_EVENT = "customer-profile-updated";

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

const GROUPS = [
  {
    title: "My Account",
    icon: UserRound,
    links: [
      { href: "/profile", label: "Profile", icon: UserRound },
      { href: "/profile/password", label: "Change Password", icon: KeyRound },
    ],
  },
  { title: "My Purchase", icon: Package, links: [{ href: "/profile/orders", label: "My Orders", icon: Package }] },
  { title: "My Bookings", icon: CalendarDays, links: [{ href: "/profile/bookings", label: "Pitch Bookings", icon: CalendarDays }] },
];
const ALL_LINKS = GROUPS.flatMap((group) => group.links);

export function AccountShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, readCustomer, () => "");
  const [allowed, setAllowed] = useState(false);

  let customer: StoredCustomer = {};
  try {
    customer = raw ? (JSON.parse(raw) as StoredCustomer) : {};
  } catch {}

  useEffect(() => {
    if (!localStorage.getItem("customerToken")) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname + window.location.search)}`);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- login state lives in localStorage
    setAllowed(true);
  }, [pathname, router]);

  function logout() {
    localStorage.removeItem("customerToken");
    localStorage.removeItem("customer");
    window.location.href = "/";
  }

  const isActive = (href: string) => (href === "/profile" ? pathname === "/profile" : pathname.startsWith(href));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8 lg:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 border-b pb-5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink font-heading text-lg font-extrabold text-brand">
              {initialsOf(customer.name)}
            </span>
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
