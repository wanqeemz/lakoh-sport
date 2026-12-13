"use client";
// PANEL BELI PRODUK: pilih warna, saiz dan kuantiti, kemudian Add to cart / Buy now.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Minus, Plus, ShoppingCart, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { colorVariants, compareSizes, isKidsSize, sizeLabel, sizeName, type ProductSize } from "@/lib/api/products";
import { useProductColor } from "@/lib/store/product-color";
import { ColorPicker } from "@/components/products/color-picker";
import { isVideo } from "@/lib/media";
import { useCartStore } from "@/lib/store/cart-store";
import { requireLogin } from "@/lib/login-gate";
import { hasSizeChart } from "@/lib/api/size-charts";
import { SizeChartButton } from "@/components/shop/size-chart-dialog";
import type { ProductColor, ProductSizeChart } from "@/lib/types/product";
import { cn } from "@/lib/utils";
import { BackInStock } from "@/components/products/back-in-stock";

type ProductVariant = {
  id: number;
  productId: number;
  color?: string;
  size: ProductSize;
  stock: number;
};

type ProductPurchaseProps = {
  productId: number;
  name: string;
  image: string | null;
  price: number;
  variants: ProductVariant[];
  category: string;
  sizeChart?: ProductSizeChart | null;
  /** Colours (each with its own stock per size); [] = none. */
  colors?: ProductColor[];
};

const LOW_STOCK = 5;
const money = (value: number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(value);

// Komponen panel beli.
export function ProductPurchase({ productId, name, image, price, variants, category, sizeChart, colors = [] }: ProductPurchaseProps) {
  const router = useRouter();
  const addItem = useCartStore((state) => state.addItem);
  const [color, setColor] = useProductColor(productId, colors, variants);
  const colorInfo = colors.find((item) => item.name === color);
  const stockOfColor = (name: string) => colorVariants(variants, name).reduce((sum, variant) => sum + variant.stock, 0);

  // Sizes (of the chosen colour) in their usual order (XS → XXL, then Free size).
  const sorted = colorVariants(variants, color).sort((a, b) => compareSizes(a.size, b.size));
  const available = sorted.filter((variant) => variant.stock > 0);

  const [pickedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [pickedQuantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  // The size picked while the chosen colour has it in stock (else the only size in stock),
  // and the quantity kept within that stock (the colour can change).
  const selected = available.find((variant) => variant.size === pickedSize) ?? (available.length === 1 ? available[0] : undefined);
  const selectedSize = selected?.size ?? null;
  const maxQuantity = selected?.stock ?? 0;
  const quantity = Math.max(1, Math.min(pickedQuantity, maxQuantity || 1));
  const soldOut = available.length === 0;
  const allSoldOut = !variants.some((variant) => variant.stock > 0);

  // Masukkan ke troli (dan terus ke checkout jika Buy now).
  function addToCart(goToCheckout: boolean) {
    if (!requireLogin(goToCheckout ? "buy this item" : "add items to your cart")) return;
    if (!selected) {
      toast.add({ title: "Choose a size first", type: "error" });
      return;
    }
    // The colour's own photo in the cart, when it has one.
    const colorImage = colorInfo?.images.find((url) => !isVideo(url));
    addItem({ productId, name, image: colorImage ?? image, price, size: selected.size, ...(color ? { color } : {}), quantity, stock: selected.stock });
    if (goToCheckout) {
      router.push("/checkout");
      return;
    }
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
    toast.add({ title: "Added to cart", description: `${name} · ${color ? `${color} · ` : ""}${sizeName(selected.size)} × ${quantity}`, type: "success" });
  }

  return (
    <div className="mt-7 space-y-6">
      {/* Colour */}
      <ColorPicker colors={colors} selected={color} onSelect={setColor} stockOf={stockOfColor} />

      {/* Size */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold uppercase tracking-wider">
            Size{selected && <span className="ml-2 font-normal normal-case tracking-normal text-muted-foreground">{sizeName(selected.size)}</span>}
          </p>
          <div className="flex items-center gap-3">
            {soldOut && colors.length > 0 && !allSoldOut && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">Sold out in {color}</span>}
            {allSoldOut && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">Sold out</span>}
            {hasSizeChart(category) && <SizeChartButton category={category} productChart={sizeChart} selectedSize={selectedSize} sizes={sorted.map((variant) => variant.size)} />}
          </div>
        </div>
        {[
          { key: "adult", label: "Adult", list: sorted.filter((variant) => !isKidsSize(variant.size)) },
          { key: "kids", label: "Kids", list: sorted.filter((variant) => isKidsSize(variant.size)) },
        ]
          .filter((group) => group.list.length)
          .map((group, _index, groups) => (
        <div key={group.key} className={cn(groups.length > 1 && "mt-3 first:mt-0")}>
        {groups.length > 1 && <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>}
        <div className="flex flex-wrap gap-2">
          {group.list.map((variant) => {
            const out = variant.stock <= 0;
            const isSelected = selectedSize === variant.size;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={out}
                aria-pressed={isSelected}
                title={out ? "Sold out" : `${variant.stock} in stock`}
                onClick={() => {
                  setSelectedSize(variant.size);
                  setQuantity(1);
                }}
                className={cn(
                  "relative h-12 min-w-14 rounded-xl border-2 px-4 text-sm font-bold transition-all",
                  isSelected
                    ? "border-ink bg-ink text-ink-foreground shadow-md shadow-ink/20"
                    : "border-border bg-card hover:-translate-y-0.5 hover:border-ink",
                  out && "cursor-not-allowed border-dashed bg-muted/50 text-muted-foreground/60 line-through hover:translate-y-0 hover:border-border"
                )}
              >
                {sizeLabel(variant.size)}
                {isSelected && (
                  <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground ring-2 ring-background">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        </div>
          ))}
        {!selected && !soldOut && <p className="mt-2 text-xs text-muted-foreground">Choose a size to see what&apos;s in stock.</p>}
      </div>

      {/* Sold-out sizes of this colour: "tell me when it's back" */}
      <BackInStock productId={productId} soldOut={sorted.filter((variant) => variant.stock <= 0).map((variant) => ({ color: variant.color ?? "", size: variant.size }))} />

      {/* Quantity + stock */}
      {selected && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-wider">Quantity</p>
            <div className="flex h-12 w-fit items-center rounded-xl border-2 bg-card">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                className="flex h-full w-11 items-center justify-center rounded-l-xl hover:bg-muted disabled:opacity-30"
              >
                <Minus className="size-4" />
              </button>
              <span className="w-10 text-center font-heading text-xl font-bold tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))}
                disabled={quantity >= maxQuantity}
                className="flex h-full w-11 items-center justify-center rounded-r-xl hover:bg-muted disabled:opacity-30"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </div>
          <div className="min-w-40 flex-1 pt-6">
            {maxQuantity <= LOW_STOCK ? (
              <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">Only {maxQuantity} left in this {color ? "color and size" : "size"}. Order soon!</p>
            ) : (
              <p className="flex items-center gap-1.5 text-sm font-medium text-brand-strong">
                <span className="size-2 rounded-full bg-brand-strong" /> In stock · {maxQuantity} available
              </p>
            )}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", maxQuantity <= LOW_STOCK ? "bg-amber-400" : "bg-brand-strong")}
                style={{ width: `${Math.min(100, (maxQuantity / 20) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-3">
        {selected && quantity > 1 && (
          <p className="text-sm text-muted-foreground">
            Subtotal: <span className="font-semibold text-foreground">{money(price * quantity)}</span>
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Button type="button" variant="brand" size="lg" className="h-12 text-base" disabled={soldOut} onClick={() => addToCart(false)}>
            {added ? <Check className="size-5" /> : <ShoppingCart className="size-5" />}
            {added ? "Added!" : "Add to cart"}
          </Button>
          <Button type="button" size="lg" className="h-12 text-base" disabled={soldOut} onClick={() => addToCart(true)}>
            <Zap className="size-5" /> Buy now
          </Button>
        </div>
      </div>
    </div>
  );
}
