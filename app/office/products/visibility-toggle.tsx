"use client";
// Suis PAPAR / SEMBUNYI produk dari kedai.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { API_URL } from "@/lib/config";
import type { Product } from "@/lib/types/product";

/** Office › Products: show a product in the shop or hide it (stock, pictures and orders stay). */
export function VisibilityToggle({ product }: { product: Product }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const shown = product.isActive !== false;

  // Tukar status papar produk.
  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      const token = localStorage.getItem("adminToken");
      if (!token) throw new Error("Admin session not found. Please log in again.");
      const response = await fetch(`${API_URL}/api/products/${product.id}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isActive: !shown }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to update the product");
      toast.add({ title: shown ? "Hidden from the shop" : "Shown in the shop", description: product.name, type: "success" });
      router.refresh();
    } catch (error) {
      toast.add({ title: "Error", description: error instanceof Error ? error.message : "Unable to update the product", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" onClick={() => void toggle()} disabled={busy} title={shown ? "Hide from the shop" : "Show in the shop"}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      {shown ? "Hide" : "Show"}
    </Button>
  );
}
