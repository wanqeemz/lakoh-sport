"use client";
// TROLI SISI (cart sheet): pratonton troli yang terbuka dari tepi skrin.

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { useCartStore } from "@/lib/store/cart-store";
import { teamSizeSummary } from "@/lib/team-order";
import { assetUrl, cartLine, cartSubtotal, summarizeSizes } from "@/lib/custom-jersey";
import { designStyle, imageCount, styleLabel } from "@/lib/jersey-design";
import { sizeLabel } from "@/lib/api/products";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { BlurImage } from "@/components/products/blur-image";
import { teamArtworkOf } from "@/lib/team-order";

type CartSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CartSheet({
  open,
  onOpenChange,
}: CartSheetProps) {
  const items = useCartStore((state) => state.items);

  const updateQuantity = useCartStore(
    (state) => state.updateQuantity
  );

  const removeItem = useCartStore(
    (state) => state.removeItem
  );

  const removeCustomJersey = useCartStore(
    (state) => state.removeCustomJersey
  );

  const total = cartSubtotal(items);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>
            Shopping Cart
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4">
          {items.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-muted-foreground">
                Your cart is empty.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => {
                const line = cartLine(item, items);
                const imageUrl = assetUrl(item.image);

                // Customer-designed jersey: quantity = number of players.
                if (item.type === "CUSTOM_JERSEY") {
                  return (
                    <div key={item.cartItemId} className="flex gap-3 border-b pb-4">
                      {imageUrl ? (
                        <BlurImage src={imageUrl} alt={item.name} className="h-20 w-20 rounded-md bg-muted" />
                      ) : (
                        <div className="h-20 w-20 rounded-md bg-muted" />
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{item.name}</p>
                        <p className="text-xs font-medium text-primary">
                          {styleLabel(designStyle(item.design))} · {imageCount(item.design)} image{imageCount(item.design) === 1 ? "" : "s"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {line.quantity} player{line.quantity === 1 ? "" : "s"} · {summarizeSizes(item.players.map((player) => player.size))}
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {line.quantity} × RM {line.unitPrice.toFixed(2)} = RM {line.total.toFixed(2)}
                        </p>

                        <div className="mt-2 flex items-center justify-between">
                          <Link
                            href={`/jersey-designer?edit=${encodeURIComponent(item.cartItemId)}`}
                            onClick={() => onOpenChange(false)}
                            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit design
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => removeCustomJersey(item.cartItemId)}
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (item.type === "TEAM_ORDER") {
                  return (
                    <div key={item.cartItemId} className="flex gap-3 border-b pb-4">
                      {imageUrl ? (
                        <BlurImage src={imageUrl} alt={item.name} className="h-20 w-20 rounded-md" />
                      ) : (
                        <div className="h-20 w-20 rounded-md bg-muted" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{item.name}</p>
                        <p className="text-xs font-medium text-primary">Team order{teamArtworkOf(item).length ? ` · ${teamArtworkOf(item).length} artwork` : ""}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {line.quantity} player{line.quantity === 1 ? "" : "s"}{item.color ? ` · ${item.color}` : ""} · {teamSizeSummary(item.players)}
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {line.quantity} × RM {line.unitPrice.toFixed(2)} = RM {line.total.toFixed(2)}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <Link
                            href={`/products/${item.productId}?team=${encodeURIComponent(item.cartItemId)}#team-order`}
                            onClick={() => onOpenChange(false)}
                            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit players
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => removeCustomJersey(item.cartItemId)}
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={`${item.productId}-${item.color ?? ""}-${item.size}`} className="flex gap-3 border-b pb-4">
                    {imageUrl ? (
                      <BlurImage src={imageUrl} alt={item.name} className="h-20 w-20 rounded-md" />
                    ) : (
                      <div className="h-20 w-20 rounded-md bg-muted" />
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.name}</p>

                      <p className="text-sm text-muted-foreground">
                        {item.color && <>Color: {item.color} · </>}Size: {sizeLabel(item.size)}
                      </p>

                      <p className="mt-1 text-sm font-semibold">
                        RM {line.total.toFixed(2)}
                      </p>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => updateQuantity(item.productId, item.size, item.quantity - 1, item.color)}
                            disabled={item.quantity <= 1}
                          >
                            <Minus className="h-4 w-4" />
                          </Button>

                          <span className="w-8 text-center text-sm font-medium">
                            {item.quantity}
                          </span>

                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => updateQuantity(item.productId, item.size, item.quantity + 1, item.color)}
                            disabled={item.quantity >= item.stock}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => removeItem(item.productId, item.size, item.color)}
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t p-4">
            <div className="flex justify-between text-lg font-semibold">
              <span>Subtotal</span>

              <span>
                RM {total.toFixed(2)}
              </span>
            </div>

            <Button
              variant="brand"
              size="lg"
              className="mt-4 w-full"
            >
              <Link
                href="/checkout"
                onClick={() => onOpenChange(false)}
              >
                Proceed to Checkout
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
