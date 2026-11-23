"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useCartStore } from "@/lib/store/cart-store";
import { sizeLabel } from "@/lib/api/products";
import { assetUrl, cartLine, cartSubtotal, summarizeSizes } from "@/lib/custom-jersey";

export default function CartPage() {
  const items = useCartStore((state) => state.items);

  const total = cartSubtotal(items);

  return (
    <div className="min-h-screen bg-background">
        
      <main className="mx-auto max-w-7xl px-6 py-10">
        <h1 className="text-3xl font-bold">
          Shopping Cart
        </h1>

        {items.length === 0 ? (
          <div className="mt-10 text-center">
            <p className="text-muted-foreground">
              Your cart is empty.
            </p>

            <Button className="mt-4">
              <Link href="/products">
                Browse Products
              </Link>
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {items.map((item) => (
                <div
                  key={
                    item.type === "CUSTOM_JERSEY"
                      ? item.cartItemId
                      : `${item.productId}-${item.size}`
                  }
                  className="flex gap-4 rounded-xl border p-4"
                >
                  {item.image ? (
                    <img
                      src={assetUrl(item.image)!}
                      alt={item.name}
                      className="h-24 w-24 rounded-md object-cover"
                    />
                  ) : (
                    <div className="h-24 w-24 rounded-md bg-muted" />
                  )}

                  <div className="flex-1">
                    <h2 className="font-semibold">
                      {item.name}
                    </h2>

                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.type === "CUSTOM_JERSEY"
                        ? `${item.players.length} players · ${summarizeSizes(item.players.map((player) => player.size))}`
                        : `Size: ${sizeLabel(item.size)}`}
                    </p>

                    <p className="mt-2 font-medium">
                      RM {cartLine(item, items).unitPrice.toFixed(2)} each
                    </p>

                    <p className="mt-1 text-sm">
                      Quantity: {cartLine(item, items).quantity}
                    </p>

                    {item.type === "CUSTOM_JERSEY" && (
                      <Link
                        href={`/jersey-designer?edit=${encodeURIComponent(item.cartItemId)}`}
                        className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
                      >
                        Edit design
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="h-fit rounded-xl border p-6">
              <h2 className="text-lg font-semibold">
                Order Summary
              </h2>

              <div className="mt-4 flex justify-between">
                <span>Subtotal</span>

                <span className="font-semibold">
                  RM {total.toFixed(2)}
                </span>
              </div>

              <Button variant="brand" size="lg" className="mt-6 w-full">
                Proceed to Checkout
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}