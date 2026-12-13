"use client";
// Hook: semak produk dalam troli yang sudah tidak dijual atau stoknya habis.

import { useEffect, useState } from "react";

import { API_URL } from "@/lib/config";
import type { CartItem } from "@/lib/types/cart";

/**
 * Shop products in the cart that are no longer sold (hidden from the shop or
 * removed), so the cart can mark them and hold back checkout. The server
 * refuses them at checkout anyway; this only explains it earlier.
 */
export function useUnavailableProducts(items: CartItem[]) {
  const [unavailable, setUnavailable] = useState<Set<number>>(new Set());
  const ids = [...new Set(items.flatMap((item) => (item.type === "CUSTOM_JERSEY" ? [] : [item.productId])))].sort((a, b) => a - b);
  const key = ids.join(",");

  useEffect(() => {
    if (!key) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to check
      setUnavailable(new Set());
      return;
    }
    let active = true;
    Promise.all(
      key.split(",").map(async (id) => {
        try {
          const response = await fetch(`${API_URL}/api/products/${id}`, { cache: "no-store" });
          if (response.status === 404) return Number(id);
          const result = await response.json().catch(() => null);
          return result?.data?.isActive === false ? Number(id) : null;
        } catch {
          return null; // offline: don't block the cart for that
        }
      })
    ).then((results) => {
      if (active) setUnavailable(new Set(results.filter((id): id is number => id !== null)));
    });
    return () => {
      active = false;
    };
  }, [key]);

  return unavailable;
}
