"use client";

import { useState } from "react";
import { ProductForm } from "./product-form";
import type { Product } from "@/lib/types/product";

type ProductCardProps = {
  product: Product;
};

export function ProductCard({
  product,
}: ProductCardProps) {
  
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="rounded-lg border p-6">
      <h2 className="font-semibold">
        {product.name}
      </h2>

      <p className="mt-2 text-muted-foreground">
        RM {Number(product.price).toFixed(2)}
      </p>

      <button
        type="button"
        onClick={() => setIsEditing(true)}
        className="mt-4 rounded-md border px-4 py-2"
        >
        Edit
        </button>

        {isEditing && (
        <div className="mt-4">
            <ProductForm product={product} />
        </div>
        )}

    </div>
  );
}