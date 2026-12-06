"use client";
// BUTANG WISHLIST (ikon hati) pada produk.

import { useEffect, useState, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { motion } from "motion/react";

import { toast } from "@/components/ui/toast";
import { getWishlistIds, setWishlisted } from "@/lib/api/wishlist";
import { CUSTOMER_TOKEN_EVENT, requireLogin, useCustomerSignedIn } from "@/lib/login-gate";
import { cn } from "@/lib/utils";

// One copy of the customer's wishlist IDs for every heart on the page.
let ids: Set<number> | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function load() {
  if (loading) return loading;
  loading = getWishlistIds()
    .then((list) => {
      ids = new Set(list);
    })
    .catch(() => {
      ids = new Set();
    })
    .finally(emit);
  return loading;
}

function reset() {
  ids = null;
  loading = null;
  emit();
}

if (typeof window !== "undefined") {
  // Another account (or none): read the list again.
  window.addEventListener(CUSTOMER_TOKEN_EVENT, reset);
}

function useWishlisted(productId: number) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (ids ? ids.has(productId) : false),
    () => false
  );
}

/** Heart button: keep a product in the wishlist (Profile › Wishlist). Guests are asked to log in. */
// Komponen butang.
export function WishlistButton({ productId, productName, className, size = "md" }: { productId: number; productName: string; className?: string; size?: "md" | "lg" }) {
  const signedIn = useCustomerSignedIn();
  const saved = useWishlisted(productId);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (signedIn && !ids) void load();
  }, [signedIn]);

  // Tambah/buang dari wishlist (perlu log masuk).
  async function toggle(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!requireLogin("save products to your wishlist")) return;
    if (busy) return;
    const wanted = !saved;
    setBusy(true);
    // Show it at once; put it back if the server says no.
    ids = new Set(ids ?? []);
    if (wanted) ids.add(productId);
    else ids.delete(productId);
    emit();
    try {
      await setWishlisted(productId, wanted);
      toast.add({ title: wanted ? "Saved to your wishlist" : "Removed from your wishlist", description: wanted ? "Find it in Profile › Wishlist." : undefined, type: "success" });
    } catch (error) {
      ids = new Set(ids);
      if (wanted) ids.delete(productId);
      else ids.add(productId);
      emit();
      toast.add({ title: "Unable to update your wishlist", description: error instanceof Error ? error.message : undefined, type: "error" });
    } finally {
      setBusy(false);
    }
  }

  const big = size === "lg";
  return (
    <button
      type="button"
      onClick={(event) => void toggle(event)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${productName} from your wishlist` : `Save ${productName} to your wishlist`}
      title={saved ? "In your wishlist" : "Save to wishlist"}
      className={cn(
        "flex items-center justify-center rounded-full border bg-background/90 shadow-sm backdrop-blur transition-colors hover:border-rose-400 hover:text-rose-500",
        big ? "size-11" : "size-9",
        saved ? "border-rose-300 text-rose-500" : "text-foreground",
        className
      )}
    >
      <motion.span key={saved ? "on" : "off"} initial={{ scale: saved ? 0.6 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }} className="flex">
        <Heart className={cn(big ? "size-5" : "size-4", saved && "fill-current")} />
      </motion.span>
    </button>
  );
}
