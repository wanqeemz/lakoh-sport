"use client";
// HALAMAN PROFIL - WISHLIST saya.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ImageOff, Loader2, ShoppingBag, Trash2 } from "lucide-react";

import { AccountPanel, Feedback } from "@/components/account/account-shell";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { getWishlist, setWishlisted, WISHLIST_EVENT, type WishlistProduct } from "@/lib/api/wishlist";
import { assetUrl } from "@/lib/custom-jersey";

const money = (value: string) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(Number(value));

/** Profile › Wishlist: products the customer saved with the heart button. */
export default function WishlistPage() {
  const [items, setItems] = useState<WishlistProduct[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  // Muat senarai wishlist.
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      getWishlist(controller.signal)
        .then(setItems)
        .catch((err) => {
          if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load your wishlist");
        });
    void load();
    // A heart was tapped somewhere else on the page.
    window.addEventListener(WISHLIST_EVENT, load);
    return () => {
      controller.abort();
      window.removeEventListener(WISHLIST_EVENT, load);
    };
  }, []);

  // Buang produk dari wishlist.
  async function remove(item: WishlistProduct) {
    setBusyId(item.id);
    try {
      await setWishlisted(item.id, false);
      setItems((list) => list?.filter((entry) => entry.id !== item.id) ?? null);
      toast.add({ title: "Removed from your wishlist", description: item.name, type: "success" });
    } catch (err) {
      toast.add({ title: "Unable to remove it", description: err instanceof Error ? err.message : undefined, type: "error" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AccountPanel
      title="Wishlist"
      description={items ? `${items.length} saved product${items.length === 1 ? "" : "s"}` : "Products you saved for later"}
      action={
        <Button variant="outline" nativeButton={false} render={<Link href="/products" />}>
          <ShoppingBag className="size-4" /> Shop
        </Button>
      }
    >
      <Feedback error={error} success="" />
      {!items && !error ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => <div key={item} className="h-64 animate-pulse rounded-xl border bg-muted/50" />)}
        </div>
      ) : items && items.length === 0 ? (
        <div className="py-10 text-center">
          <Heart className="mx-auto size-10 text-muted-foreground/50" />
          <p className="mt-3 font-medium">Nothing saved yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Tap the heart on any product to keep it here for later.</p>
          <Button className="mt-5" variant="brand" nativeButton={false} render={<Link href="/products" />}>
            Browse the shop
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items?.map((item) => (
            <li key={item.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
              <Link href={`/products/${item.id}`} className="relative aspect-square overflow-hidden bg-white">
                {item.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(item.image) ?? undefined} alt={item.name} loading="lazy" className={`h-full w-full object-cover ${item.inStock ? "" : "opacity-60 grayscale"}`} />
                ) : (
                  <ImageOff className="absolute inset-0 m-auto size-9 text-muted-foreground" />
                )}
                {!item.inStock && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-white">
                    {item.isActive ? "Sold out" : "Unavailable"}
                  </span>
                )}
              </Link>
              <div className="flex flex-1 flex-col gap-1 border-t p-3.5">
                <Link href={`/products/${item.id}`} className="line-clamp-2 font-heading text-lg font-bold uppercase leading-tight hover:underline">
                  {item.name}
                </Link>
                <p className="font-bold">{money(item.price)}</p>
                <div className="mt-auto flex gap-2 pt-2">
                  <Button className="flex-1" size="sm" variant={item.inStock ? "brand" : "outline"} nativeButton={false} render={<Link href={`/products/${item.id}`} />}>
                    {item.inStock ? "Choose size" : "Notify me"}
                  </Button>
                  <Button size="sm" variant="outline" aria-label={`Remove ${item.name}`} disabled={busyId === item.id} onClick={() => void remove(item)}>
                    {busyId === item.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AccountPanel>
  );
}
