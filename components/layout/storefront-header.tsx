"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogOut, ShoppingCart, Sparkles } from "lucide-react";

import { CustomerAvatar, storeCustomer, useStoredCustomer } from "@/components/account/account-shell";
import { Button } from "@/components/ui/button";
import { getCustomerProfile } from "@/lib/api/customer-profile";
import { CartSheet } from "@/components/cart/cart-sheet";
import { useCartStore } from "@/lib/store/cart-store";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { signOutCustomer } from "@/lib/customer-session";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Shop" },
  { href: "/jersey-designer", label: "Customize" },
  { href: "/facilities", label: "Facilities" },
];

export function StorefrontHeader() {
  const pathname = usePathname();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const customer = useStoredCustomer();

  const cartItems = useCartStore((state) => state.items);
  const cartCount = cartItems.reduce(
    (total, item) => total + (item.type === "CUSTOM_JERSEY" ? item.players.length : item.quantity),
    0
  );

  const handleLogout = () => {
    signOutCustomer();
    setIsLoggedIn(false);
    window.location.href = "/";
  };

  useEffect(() => {
    const signedIn = !!localStorage.getItem("customerToken");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- login state lives in localStorage
    setIsLoggedIn(signedIn);
    if (!signedIn) return;
    // Refresh the saved name and picture (they may have changed on another device).
    const controller = new AbortController();
    getCustomerProfile(controller.signal)
      .then((result) => storeCustomer(result.data))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const links = NAV;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-white/10 bg-ink/95 text-ink-foreground backdrop-blur supports-[backdrop-filter]:bg-ink/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Lakoh Sport home">
            <BrandLogo priority className="h-10 sm:h-11" />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink-foreground",
                  isActive(link.href) && "bg-white/10 text-ink-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <Link
              href="/jersey-designer"
              className="hidden h-9 items-center gap-2 rounded-lg bg-brand px-3.5 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/85 sm:inline-flex"
            >
              <Sparkles className="size-4" /> Design your kit
            </Link>
            {isLoggedIn && (
              <Link
                href="/profile"
                aria-label={customer.name ? `My Account (${customer.name})` : "My Account"}
                title="My Account (orders, bookings, profile)"
                aria-current={pathname.startsWith("/profile") ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full pl-1 pr-1 text-sm font-medium md:pr-3 text-ink-muted hover:bg-white/10 hover:text-ink-foreground",
                  pathname.startsWith("/profile") && "bg-white/10 text-ink-foreground"
                )}
              >
                <CustomerAvatar
                  name={customer.name}
                  avatarUrl={customer.avatarUrl}
                  className="size-7 bg-brand text-[11px] text-brand-foreground ring-2 ring-white/15"
                />
                <span className="hidden max-w-[9rem] truncate md:inline">{customer.name?.trim().split(/\s+/)[0] || "My Account"}</span>
              </Link>
            )}
            {isLoggedIn && (
              <NotificationBell
                key={customer.email ?? "customer"}
                audience="customer"
                allHref="/profile/notifications"
                className="text-ink-muted hover:bg-white/10 hover:text-ink-foreground [&>span]:ring-ink"
              />
            )}
            <ThemeToggle className="text-ink-muted hover:bg-white/10 hover:text-ink-foreground" />
            <Button
              variant="ghost"
              size="icon-lg"
              className="relative text-ink-muted hover:bg-white/10 hover:text-ink-foreground"
              onClick={() => setCartOpen(true)}
              aria-label="Shopping cart"
            >
              <ShoppingCart className="size-5" />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-brand-foreground">
                  {cartCount}
                </span>
              )}
            </Button>
            {isLoggedIn ? (
              <Button variant="ghost" className="text-ink-muted hover:bg-white/10 hover:text-ink-foreground" onClick={handleLogout}>
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg border border-white/20 px-3 text-sm font-medium hover:bg-white/10"
              >
                Login
              </Link>
            )}
          </div>
        </div>
        <nav
          aria-label="Mobile customer navigation"
          className="flex gap-1 overflow-x-auto whitespace-nowrap border-t border-white/10 px-3 py-2 text-sm font-medium lg:hidden"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-ink-muted",
                isActive(link.href) && "bg-brand text-brand-foreground"
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <CartSheet open={cartOpen} onOpenChange={setCartOpen} />
    </>
  );
}
