"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/lib/store/cart-store";
import { toast } from "@/components/ui/toast"
import { sizeLabel, type ProductSize } from "@/lib/api/products";

type ProductVariant = {
  id: number;
  productId: number;
  size: ProductSize;
  stock: number;
};

type ProductPurchaseProps = {
  productId: number;
  name: string;
  image: string | null;
  price: number;
  variants: ProductVariant[];
};

export function ProductPurchase({
  productId,
  name,
  image,
  price,
  variants,
}: ProductPurchaseProps) {

  const availableVariants = variants.filter(
    (variant) => variant.stock > 0
  );

  const [selectedSize, setSelectedSize] = useState<
    ProductVariant["size"] | null
  >(
    availableVariants[0]?.size ?? null
  );

  // const cartItems = useCartStore((state) => state.items);

  const addItem = useCartStore((state) => state.addItem);

  const [quantity, setQuantity] = useState(1);

  const selectedVariant = variants.find(
    (variant) => variant.size === selectedSize
  );

  const maxQuantity = selectedVariant?.stock ?? 0;

  function decreaseQuantity() {
    setQuantity((current) =>
      Math.max(1, current - 1)
    );
  }

  function increaseQuantity() {
    setQuantity((current) =>
      Math.min(maxQuantity, current + 1)
    );
  }

  return (
    <div className="mt-8 space-y-6">
      {/* Size */}
      <div>
        <p className="mb-3 text-sm font-medium">
          Size
        </p>
        {!availableVariants.length && (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">Sold out in every size.</p>
        )}

        <div className="flex flex-wrap gap-2">
          {variants.map((variant) => {
            const isOutOfStock = variant.stock <= 0;
            const isSelected =
              selectedSize === variant.size;

            return (
              <Button
                key={variant.id}
                type="button"
                size="lg"
                className="min-w-12 px-4"
                variant={
                  isSelected
                    ? "default"
                    : "outline"
                }
                disabled={isOutOfStock}
                onClick={() => {
                  setSelectedSize(variant.size);
                  setQuantity(1);
                }}
              >
                {sizeLabel(variant.size)}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Quantity */}
      {selectedVariant && (
        <div>
          <p className="mb-3 text-sm font-medium">
            Quantity
          </p>

          <div className="flex w-fit items-center rounded-md border">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={decreaseQuantity}
              disabled={quantity <= 1}
            >
              -
            </Button>

            <span className="w-12 text-center">
              {quantity}
            </span>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={increaseQuantity}
              disabled={quantity >= maxQuantity}
            >
              +
            </Button>
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            {maxQuantity} available
          </p>
        </div>
      )}

      {/* <pre className="mt-4 rounded-md bg-muted p-4 text-xs">
        {JSON.stringify(cartItems, null, 2)}
      </pre> */}

      {/* Add to Cart */}
      <Button
        type="button"
        variant="brand"
        size="lg"
        className="w-full px-6 md:w-fit"
        disabled={!selectedVariant}
        onClick={() => {
            if (!selectedVariant) return;

            addItem({
                productId,
                name,
                image,
                price,
                size: selectedVariant.size,
                quantity,
                stock: selectedVariant.stock,
            });

            toast.add({
                title: "Added to cart",
                description: `${name} - Size ${sizeLabel(selectedVariant.size)} × ${quantity}`,
                type: "success",
            });

        }}
        >
        Add to Cart
        </Button>

    </div>
  );
}