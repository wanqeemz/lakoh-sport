"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { ShoppingCart, LogOut, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CartSheet } from "@/components/cart/cart-sheet";
import { useCartStore } from "@/lib/store/cart-store";

export function StorefrontHeader() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const cartItems = useCartStore(
    (state) => state.items
  );

  const cartCount = cartItems.reduce(
    (total, item) =>
      total + (item.type === "CUSTOM_JERSEY" ? item.players.length : item.quantity),
    0
  );

  const handleLogout = () => {
    localStorage.removeItem("customerToken");
    localStorage.removeItem("customer");

    setIsLoggedIn(false);
    window.location.href = "/";
  };

  useEffect(() => {
    const token = localStorage.getItem(
      "customerToken"
    );

    setIsLoggedIn(!!token);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
          {/* Logo */}
          <Link
            href="/"
            className="text-xl font-bold tracking-tight"
          >
            LAKOH SPORT
          </Link>

          {/* Navigation */}
          <nav className="hidden items-center gap-4 xl:gap-6 lg:flex">
            <Link
              href="/"
              className="text-sm font-medium hover:text-primary"
            >
              Home
            </Link>

            <Link
              href="/products"
              className="text-sm font-medium hover:text-primary"
            >
              Jerseys
            </Link>

            <Link
              href="/jersey-designer"
              className="text-sm font-medium hover:text-primary"
            >
              Customize Jersey
            </Link>

            <Link
              href="/facilities"
              className="text-sm font-medium hover:text-primary"
            >
              Facilities
            </Link>

            {isLoggedIn && <Link href="/bookings" className="text-sm font-medium hover:text-primary">My Bookings</Link>}

            {/* <Link
              href="/promotions"
              className="text-sm font-medium hover:text-primary"
            >
              Promotions
            </Link> */}

            {isLoggedIn && (
              <Link
                href="/orders"
                className="text-sm font-medium hover:text-primary"
              >
                My Orders
              </Link>
            )}

          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {isLoggedIn && <Link href="/profile" aria-label="My Profile" title="My Profile" className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"><UserRound className="size-5" /></Link>}
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => setCartOpen(true)}
              aria-label="Shopping cart"
            >
              <ShoppingCart className="h-5 w-5" />

              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs text-primary-foreground">
                  {cartCount}
                </span>
              )}
            </Button>

            
          {isLoggedIn ? (
          <Button
            variant="ghost"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        ) : (
          <Button variant="ghost">
            <Link href="/login">Login</Link>
          </Button>
        )}

          </div>
        </div>
        <nav aria-label="Mobile customer navigation" className="flex gap-5 overflow-x-auto whitespace-nowrap border-t px-4 py-3 text-sm font-medium lg:hidden">
          <Link href="/">Home</Link>
          <Link href="/products">Jerseys</Link>
          <Link href="/jersey-designer">Customize Jersey</Link>
          <Link href="/facilities">Facilities</Link>
          {isLoggedIn && <><Link href="/profile">My Profile</Link><Link href="/bookings">My Bookings</Link><Link href="/orders">My Orders</Link></>}
        </nav>
      </header>

      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
      />
    </>
  );
}
