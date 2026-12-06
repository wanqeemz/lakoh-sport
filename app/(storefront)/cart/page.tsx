"use client";
// HALAMAN TROLI: senarai item, ubah kuantiti, buang item dan jumlah harga.

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImageOff,
  Lock,
  Minus,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Users,
} from "lucide-react";

import { CheckoutSteps } from "@/components/shop/checkout-steps";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { sizeLabel } from "@/lib/api/products";
import { getShippingRates, type ShippingRates } from "@/lib/api/shipping";
import {
  assetUrl,
  cartLine,
  cartSubtotal,
  customJerseyQuantity,
  customJerseyUnitPrice,
  nextPriceTier,
  summarizeSizes,
} from "@/lib/custom-jersey";
import { designStyle, imageCount, printsNames, styleLabel } from "@/lib/jersey-design";
import { useCartStore } from "@/lib/store/cart-store";
import { useUnavailableProducts } from "@/lib/use-unavailable-products";
import { hasCartItemId, type CartItem } from "@/lib/types/cart";
import { teamSizeSummary } from "@/lib/team-order";
import { BlurImage } from "@/components/products/blur-image";
import { teamArtworkOf } from "@/lib/team-order";

const money = (value: number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(value);

// The cart lives in this browser's storage: render it only on the client.
const subscribeNothing = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNothing, () => true, () => false);

function itemKey(item: CartItem) {
  return hasCartItemId(item) ? item.cartItemId : `${item.productId}-${item.color ?? ""}-${item.size}`;
}

// Komponen utama halaman troli.
export default function CartPage() {
  const isClient = useIsClient();
  const items = useCartStore((state) => state.items);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const removeCustomJersey = useCartStore((state) => state.removeCustomJersey);
  const clearCart = useCartStore((state) => state.clearCart);

  const [rates, setRates] = useState<ShippingRates | null>(null);
  // Semak item yang sudah tidak dijual atau kehabisan stok.
  useEffect(() => {
    getShippingRates().then(setRates).catch(() => {});
  }, []);

  const cartItems = isClient ? items : [];
  const total = cartSubtotal(cartItems);
  const pieces = cartItems.reduce((sum, item) => sum + cartLine(item, cartItems).quantity, 0);
  const customCount = customJerseyQuantity(cartItems);
  const nextTier = customCount ? nextPriceTier(customCount) : null;
  const unavailable = useUnavailableProducts(cartItems);
  const blocked = cartItems.some((item) => item.type !== "CUSTOM_JERSEY" && unavailable.has(item.productId));
  const tierPrice = customCount ? customJerseyUnitPrice(customCount) : null;

  // Buang item dari troli.
  function remove(item: CartItem) {
    if (hasCartItemId(item)) removeCustomJersey(item.cartItemId);
    else removeItem(item.productId, item.size, item.color);
    toast.add({ title: "Removed from cart", description: item.name, type: "success" });
  }

  return (
    <main className="w-full">
      {/* Header */}
      <section className="bg-stadium">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10 md:flex-row md:items-end md:justify-between">
          <div>
            <Link href="/products" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink-foreground">
              <ArrowLeft className="size-4" /> Continue shopping
            </Link>
            <h1 className="text-display text-5xl font-extrabold sm:text-6xl">
              Your <span className="text-brand">cart</span>
            </h1>
            <p className="mt-2 text-ink-muted">
              {!isClient ? "Loading your cart…" : pieces ? `${pieces} item${pieces === 1 ? "" : "s"} ready to check out` : "Nothing here yet"}
            </p>
          </div>
          <CheckoutSteps current={0} />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        {!isClient ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-4">
              {[0, 1].map((key) => (
                <div key={key} className="h-36 animate-pulse rounded-2xl border bg-card" />
              ))}
            </div>
            <div className="h-72 animate-pulse rounded-2xl border bg-card" />
          </div>
        ) : cartItems.length === 0 ? (
          /* Empty cart */
          <div className="mx-auto max-w-lg rounded-3xl border bg-card px-6 py-14 text-center shadow-sm">
            <span className="relative mx-auto flex size-24 items-center justify-center rounded-full bg-brand/20">
              <ShoppingCart className="size-11 text-ink" strokeWidth={1.6} />
              <span className="absolute -right-1 top-2 flex size-7 items-center justify-center rounded-full bg-ink font-heading text-sm font-bold text-brand">0</span>
            </span>
            <h2 className="mt-6 font-heading text-3xl font-bold uppercase">Your cart is empty</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Find jerseys, pants and socks in the shop, or design a kit for your whole team.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Button variant="brand" size="lg" className="h-11 px-6" nativeButton={false} render={<Link href="/products" />}>
                <ShoppingBag className="size-4" /> Go to Shop
              </Button>
              <Button variant="outline" size="lg" className="h-11 px-6" nativeButton={false} render={<Link href="/jersey-designer" />}>
                <Sparkles className="size-4" /> Design your kit
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-4">
              {/* Bulk price nudge for custom jerseys */}
              {customCount > 0 && (
                <div className="rounded-2xl border border-brand-strong/30 bg-brand/15 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ink text-brand">
                      <Tag className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {nextTier
                          ? `Add ${nextTier.minQuantity - customCount} more custom jersey${nextTier.minQuantity - customCount === 1 ? "" : "s"} to pay ${money(nextTier.unitPrice)} each`
                          : `Best bulk price unlocked: ${money(tierPrice ?? 0)} per custom jersey`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {customCount} custom jersey{customCount === 1 ? "" : "s"} in your cart · now {money(tierPrice ?? 0)} each
                        {cartItems.some((item) => item.type === "CUSTOM_JERSEY" && (item.fabric?.surcharge ?? 0) > 0) && " + fabric"}
                      </p>
                      {nextTier && (
                        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-background">
                          <div className="h-full rounded-full bg-brand-strong" style={{ width: `${Math.min(100, (customCount / nextTier.minQuantity) * 100)}%` }} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {cartItems.map((item) => {
                const line = cartLine(item, cartItems);
                const image = assetUrl(item.image);
                const isCustom = item.type === "CUSTOM_JERSEY";
                const isTeam = item.type === "TEAM_ORDER";
                const gone = !isCustom && unavailable.has(item.productId);
                const editHref = isCustom
                  ? `/jersey-designer?edit=${encodeURIComponent(item.cartItemId)}`
                  : isTeam
                    ? `/products/${item.productId}?team=${encodeURIComponent(item.cartItemId)}#team-order`
                    : `/products/${item.productId}`;
                return (
                  <article key={itemKey(item)} className={`flex gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:gap-5 sm:p-5 ${gone ? "border-destructive/50 opacity-80" : ""}`}>
                    <Link
                      href={editHref}
                      className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white sm:size-32"
                    >
                      {image ? (
                        <BlurImage src={image} alt={item.name} className="h-full w-full" />
                      ) : (
                        <ImageOff className="size-8 text-muted-foreground" />
                      )}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {isCustom && (
                            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                              <Sparkles className="size-3" /> Custom
                            </span>
                          )}
                          {gone && (
                            <span className="mb-1 mr-1.5 inline-flex items-center rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                              No longer available
                            </span>
                          )}
                          {isTeam && (
                            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                              <Users className="size-3" /> Team order
                            </span>
                          )}
                          <h2 className="truncate font-heading text-xl font-bold uppercase leading-tight">
                            {isCustom ? item.name : <Link href={`/products/${item.productId}`} className="hover:underline">{item.name}</Link>}
                          </h2>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                            {isCustom ? (
                              <>
                                <span className="rounded-md bg-muted px-2 py-0.5">{styleLabel(designStyle(item.design))}</span>
                                {item.fabric && (
                                  <span className="rounded-md bg-ink px-2 py-0.5 font-medium text-brand">
                                    {item.fabric.name}
                                    {item.fabric.surcharge > 0 && ` +RM ${item.fabric.surcharge.toFixed(2)}`}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5">
                                  <Users className="size-3" /> {item.players.length} player{item.players.length === 1 ? "" : "s"}
                                </span>
                                <span className="rounded-md bg-muted px-2 py-0.5">{summarizeSizes(item.players.map((player) => player.size))}</span>
                                <span className="rounded-md bg-muted px-2 py-0.5">
                                  {imageCount(item.design)} image{imageCount(item.design) === 1 ? "" : "s"}
                                </span>
                                {!printsNames(item.design) && (
                                  <span className="rounded-md bg-muted px-2 py-0.5">No name &amp; number</span>
                                )}
                                {item.design.notes?.trim() && (
                                  <span className="rounded-md bg-muted px-2 py-0.5">Has notes</span>
                                )}
                              </>
                            ) : isTeam ? (
                              <>
                                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5">
                                  <Users className="size-3" /> {item.players.length} player{item.players.length === 1 ? "" : "s"}
                                </span>
                                {item.color && <span className="rounded-md bg-muted px-2 py-0.5">Color: {item.color}</span>}
                                <span className="rounded-md bg-muted px-2 py-0.5">{teamSizeSummary(item.players)}</span>
                                {teamArtworkOf(item).length > 0 && <span className="rounded-md bg-muted px-2 py-0.5">{teamArtworkOf(item).length} artwork file{teamArtworkOf(item).length === 1 ? "" : "s"}</span>}
                                {item.notes?.trim() && <span className="rounded-md bg-muted px-2 py-0.5">Has notes</span>}
                              </>
                            ) : (
                              <>
                                {item.color && <span className="rounded-md bg-muted px-2 py-0.5">Color: {item.color}</span>}
                                <span className="rounded-md bg-muted px-2 py-0.5">Size: {sizeLabel(item.size)}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          title="Remove"
                          onClick={() => remove(item)}
                          className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>

                      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
                        {isCustom || isTeam ? (
                          <Link
                            href={editHref}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted"
                          >
                            <Pencil className="size-3.5" /> {isCustom ? "Edit design & players" : "Edit players"}
                          </Link>
                        ) : (
                          <div>
                            <div className="flex h-9 w-fit items-center rounded-lg border bg-background">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                disabled={item.quantity <= 1}
                                onClick={() => updateQuantity(item.productId, item.size, item.quantity - 1, item.color)}
                                className="flex h-full w-9 items-center justify-center rounded-l-lg hover:bg-muted disabled:opacity-30"
                              >
                                <Minus className="size-3.5" />
                              </button>
                              <span className="w-9 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                disabled={item.quantity >= item.stock}
                                onClick={() => updateQuantity(item.productId, item.size, item.quantity + 1, item.color)}
                                className="flex h-full w-9 items-center justify-center rounded-r-lg hover:bg-muted disabled:opacity-30"
                              >
                                <Plus className="size-3.5" />
                              </button>
                            </div>
                            {item.quantity >= item.stock && <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">Max available: {item.stock}</p>}
                          </div>
                        )}
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">
                            {money(line.unitPrice)} × {line.quantity}
                          </p>
                          <p className="font-heading text-2xl font-bold leading-tight">{money(line.total)}</p>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Link href="/products" className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
                  <ArrowLeft className="size-4" /> Continue shopping
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Remove everything from your cart?")) clearCart();
                  }}
                  className="text-sm text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
                >
                  Clear cart
                </button>
              </div>
            </div>

            {/* Summary */}
            <aside className="space-y-4 lg:sticky lg:top-24">
              <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="bg-ink px-5 py-4 text-ink-foreground">
                  <h2 className="font-heading text-2xl font-bold uppercase">Order summary</h2>
                </div>
                <dl className="space-y-3 p-5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      Items ({pieces})
                    </dt>
                    <dd className="font-medium">{money(total)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      Delivery
                      <span className="block text-xs">By state and weight, at checkout</span>
                    </dt>
                    <dd className="text-right text-muted-foreground">
                      {rates
                        ? rates.freeShippingMin !== null && total >= rates.freeShippingMin
                          ? <span className="font-semibold text-brand-strong">Free</span>
                          : `From ${money(Math.min(rates.westFirstKg, rates.eastFirstKg))}`
                        : "At checkout"}
                    </dd>
                  </div>
                  {rates?.freeShippingMin != null && total < rates.freeShippingMin && (
                    <p className="rounded-md bg-brand/15 px-2.5 py-1.5 text-xs">
                      Add <span className="font-semibold">{money(rates.freeShippingMin - total)}</span> more for free delivery.
                    </p>
                  )}
                  <div className="flex items-end justify-between border-t pt-4">
                    <dt className="font-semibold">Items total</dt>
                    <dd className="font-heading text-3xl font-extrabold leading-none">{money(total)}</dd>
                  </div>
                </dl>
                <div className="space-y-3 px-5 pb-5">
                  {blocked ? (
                    <>
                      <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        Some items are no longer available. Remove them to continue to checkout.
                      </p>
                      <Button variant="brand" size="lg" className="h-12 w-full text-base" disabled>
                        Checkout <ArrowRight className="size-5" />
                      </Button>
                    </>
                  ) : (
                    <Button variant="brand" size="lg" className="h-12 w-full text-base" nativeButton={false} render={<Link href="/checkout" />}>
                      Checkout <ArrowRight className="size-5" />
                    </Button>
                  )}
                  <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="size-3" /> Secure payment by card or QR with Stripe
                  </p>
                </div>
              </div>

              <ul className="space-y-2 rounded-2xl border bg-card p-5 text-sm">
                {[
                  { icon: Truck, text: "Shipped with tracking" },
                  { icon: Check, text: "Order updates in My Account" },
                  { icon: Sparkles, text: "Custom designs can be edited after ordering" },
                ].map((perk) => (
                  <li key={perk.text} className="flex items-center gap-2.5">
                    <perk.icon className="size-4 shrink-0 text-brand-strong" />
                    {perk.text}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
