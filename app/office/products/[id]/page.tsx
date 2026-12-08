// OFFICE - BUTIRAN PRODUK: ringkasan stok setiap warna/saiz (stok rendah ditanda)
// dan borang edit penuh. Dibuka dari "Inventory watch" dan laporan jualan di Dashboard.

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ExternalLink, Package } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { API_URL } from "@/lib/config";
import { CATEGORY_LABEL_ONE, compareSizes, getProduct, sizeLabel } from "@/lib/api/products";
import type { Product } from "@/lib/types/product";
import { ProductForm } from "../product-form";
import { VisibilityToggle } from "../visibility-toggle";

// Sama dengan "Inventory watch": 5 unit atau kurang dikira stok rendah.
const LOW_STOCK = 5;

type ProductDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { id } = await params;
  const productId = Number(id);
  // Produk tersembunyi juga dipulangkan oleh API (isActive = false).
  let product: Product | null = null;
  if (Number.isInteger(productId) && productId > 0) {
    try {
      product = (await getProduct(productId)).data;
    } catch {
      product = null;
    }
  }

  // Produk tiada (sudah dipadam / ID salah): mesej mesra dalam susun atur office.
  if (!product) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="size-5" /> Product not found
          </CardTitle>
          <p className="text-sm text-muted-foreground">This product may have been deleted. Its past orders are kept.</p>
        </CardHeader>
        <CardContent>
          <Button variant="outline" nativeButton={false} render={<Link href="/office/products" />}>
            <ArrowLeft className="mr-2 size-4" /> All products
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Kumpulkan stok ikut warna ("" = produk tanpa warna), saiz disusun XS → XXL → kanak-kanak.
  const groups = new Map<string, Product["variants"]>();
  for (const variant of [...product.variants].sort((a, b) => compareSizes(a.size, b.size))) {
    groups.set(variant.color, [...(groups.get(variant.color) ?? []), variant]);
  }
  const totalStock = product.variants.reduce((sum, variant) => sum + variant.stock, 0);
  const lowCount = product.variants.filter((variant) => variant.stock <= LOW_STOCK).length;
  const shown = product.isActive !== false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          {product.image ? (
            <Image
              src={`${API_URL}${product.image}`}
              alt={product.name}
              width={72}
              height={72}
              // Gambar dari backend dimuat terus (pengoptimum Next menyekat alamat localhost).
              unoptimized
              className="size-18 shrink-0 rounded-lg border object-cover"
            />
          ) : (
            <div className="flex size-18 shrink-0 items-center justify-center rounded-lg border bg-muted">
              <Package className="size-6 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <Link href="/office/products" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" /> All products
            </Link>
            <h1 className="mt-1 truncate text-2xl font-bold tracking-tight">{product.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{CATEGORY_LABEL_ONE[product.category]}</span>
              <span>·</span>
              <span>RM {Number(product.price).toFixed(2)}</span>
              {product.code && (
                <>
                  <span>·</span>
                  <span>Code {product.code}</span>
                </>
              )}
              <Badge variant={shown ? "secondary" : "outline"}>{shown ? "Shown in shop" : "Hidden from shop"}</Badge>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <VisibilityToggle product={product} />
          {shown && (
            <Button variant="outline" nativeButton={false} render={<Link href={`/products/${product.id}`} target="_blank" />}>
              View in shop <ExternalLink className="ml-2 size-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Stok setiap warna / saiz */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="size-5" /> Stock
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {totalStock} unit{totalStock === 1 ? "" : "s"} in total
            {lowCount > 0 && ` · ${lowCount} size${lowCount === 1 ? "" : "s"} with ${LOW_STOCK} or fewer units`}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {groups.size === 0 && <p className="text-sm text-muted-foreground">This product has no sizes yet. Add them in the form below.</p>}
          {[...groups].map(([color, variants]) => (
            <div key={color || "-"} className="space-y-2">
              {color && <p className="text-sm font-semibold">{color}</p>}
              <div className="flex flex-wrap gap-2">
                {variants.map((variant) => (
                  <div
                    key={variant.id}
                    className={
                      variant.stock <= 0
                        ? "rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2"
                        : variant.stock <= LOW_STOCK
                          ? "rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2"
                          : "rounded-lg border px-3 py-2"
                    }
                  >
                    <p className="text-xs text-muted-foreground">{sizeLabel(variant.size)}</p>
                    <p className="text-lg font-semibold tabular-nums">{variant.stock}</p>
                    {variant.stock <= 0 && <p className="text-xs font-medium text-destructive">Out of stock</p>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Borang edit penuh (sama seperti dialog Edit dalam senarai produk) */}
      <Card>
        <CardHeader>
          <CardTitle>Edit product</CardTitle>
          <p className="text-sm text-muted-foreground">Update the stock, price, photos or sizes, then save.</p>
        </CardHeader>
        <CardContent>
          {/* key: selepas simpan, halaman dimuat semula dan borang dibina semula dengan data terkini. */}
          <ProductForm key={product.updatedAt} product={product} />
        </CardContent>
      </Card>
    </div>
  );
}
