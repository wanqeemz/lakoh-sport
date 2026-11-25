"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-error";
import { createProduct, updateProduct, uploadProductImage } from "@/lib/api";
import { CATEGORY_LABEL_ONE, PRODUCT_CATEGORIES, PRODUCT_SIZES, sizeLabel, type ProductCategory } from "@/lib/api/products";
import { productSchema, type ProductFormData } from "@/lib/validations/product.schema";
import type { Product } from "@/lib/types/product";
import { cn } from "@/lib/utils";
import { SizeChartFields, sizeChartPayload, type SizeChartDraft } from "./size-chart-fields";
import { ProductImagesField, savedImages, type ProductImageItem } from "./product-images-field";

type ProductFormProps = {
  product?: Product;
  onSuccess?: () => void;
};

// Sizes ticked by default for a new product of each kind.
const DEFAULT_SIZES: Record<ProductCategory, string[]> = {
  JERSEY: ["S", "M", "L", "XL"],
  PANTS: ["S", "M", "L", "XL"],
  SOCKS: ["FREE"],
  ACCESSORY: ["FREE"],
};

const field = "mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm";

export function ProductForm({ product, onSuccess }: ProductFormProps) {
  const router = useRouter();
  const [pictures, setPictures] = useState<ProductImageItem[]>(() => savedImages(product));
  const [sizeChart, setSizeChart] = useState<SizeChartDraft | null>(null);
  const [isActive, setIsActive] = useState(product?.isActive !== false);

  const initialCategory: ProductCategory = product?.category ?? "JERSEY";
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? "",
      category: initialCategory,
      description: product?.description ?? "",
      price: product ? Number(product.price) : 0,
      // Every size; existing ones (or the defaults for a new product) are ticked.
      variants: PRODUCT_SIZES.map((size) => {
        const existing = product?.variants?.find((variant) => variant.size === size);
        return {
          size,
          offered: product ? !!existing : DEFAULT_SIZES[initialCategory].includes(size),
          stock: existing?.stock ?? 0,
        };
      }),
    },
  });

  const variants = useWatch({ control, name: "variants" });
  const category = useWatch({ control, name: "category" });
  const offeredSizes = (variants ?? []).filter((variant) => variant.offered).map((variant) => variant.size);

  // New product: switching the category switches the default sizes.
  function onCategoryChange(category: ProductCategory) {
    if (product) return;
    PRODUCT_SIZES.forEach((size, index) => setValue(`variants.${index}.offered`, DEFAULT_SIZES[category].includes(size)));
  }

  async function onSubmit(data: ProductFormData) {
    try {
      // Upload the newly chosen pictures, keeping the gallery order.
      const images: string[] = [];
      for (const picture of pictures) {
        images.push(picture.file ? (await uploadProductImage(picture.file)).data.imageUrl : picture.url);
      }

      const payload = {
        name: data.name,
        category: data.category,
        description: data.description || null,
        price: data.price,
        image: images[0],
        images,
        isActive,
        // Jersey / pants: this product's own size chart (other kinds have none).
        sizeChart: data.category === "JERSEY" || data.category === "PANTS" ? sizeChartPayload(sizeChart, offeredSizes) : null,
        variants: data.variants.filter((variant) => variant.offered).map(({ size, stock }) => ({ size, stock })),
      };

      if (product) {
        await updateProduct(product.id, payload);
        toast.add({ title: "Success", type: "success", description: "Product updated successfully" });
      } else {
        await createProduct(payload);
        toast.add({ title: "Success", type: "success", description: "Product created successfully" });
      }

      onSuccess?.();
      reset();
      if (!product) setPictures([]);
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.add({
        title: "Error",
        type: "error",
        description: error instanceof ApiError ? error.message || "Failed to save product" : "Something went wrong",
      });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-x-8 gap-y-5 rounded-lg border p-5 md:grid-cols-2">
      {/* Left: product details */}
      <div className="min-w-0 space-y-4">
      <div>
        <label className="text-sm font-medium" htmlFor="product-name">
          Product Name
        </label>
        <input id="product-name" type="text" {...register("name")} className={field} placeholder="Home Jersey 2026" />
        {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium" htmlFor="product-category">
            Category
          </label>
          <select
            id="product-category"
            {...register("category", { onChange: (event) => onCategoryChange(event.target.value as ProductCategory) })}
            className={field}
          >
            {PRODUCT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABEL_ONE[category]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="product-price">
            Price (RM)
          </label>
          <input id="product-price" type="number" step="0.01" {...register("price", { valueAsNumber: true })} className={field} placeholder="89.90" />
          {errors.price && <p className="mt-1 text-sm text-red-500">{errors.price.message}</p>}
        </div>
      </div>

      <div>
        <label className="text-sm font-medium" htmlFor="product-description">
          Description <span className="font-normal text-muted-foreground">(optional, shown on the product page)</span>
        </label>
        <textarea
          id="product-description"
          rows={4}
          {...register("description")}
          className={field}
          placeholder="Material, fit, what it is good for…"
        />
        {errors.description && <p className="mt-1 text-sm text-red-500">{errors.description.message}</p>}
      </div>

      <ProductImagesField items={pictures} onChange={setPictures} />

      <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
        <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="block text-sm font-medium">Show in shop</span>
          <span className="block text-xs text-muted-foreground">
            Untick to hide it: customers can&apos;t find, add or buy it. Stock, pictures and past orders stay.
          </span>
        </span>
      </label>
      </div>

      {/* Right: sizes and stock */}
      <div className="min-w-0">
        <p className="text-sm font-medium">Sizes & Stock</p>
        <p className="text-xs text-muted-foreground">Tick the sizes this product comes in. Free size = one size fits all (socks, accessories).</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PRODUCT_SIZES.map((size, index) => {
            const offered = variants?.[index]?.offered;
            return (
              <div
                key={size}
                className={cn(
                  "min-w-0 space-y-2 rounded-lg border p-2.5 transition-colors",
                  offered ? "border-brand-strong/50 bg-brand/[.06]" : "bg-muted/40"
                )}
              >
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 shrink-0" {...register(`variants.${index}.offered`)} />
                  <span className="truncate">{sizeLabel(size)}</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Stock</span>
                  <input
                    type="number"
                    min="0"
                    aria-label={`Stock for ${sizeLabel(size)}`}
                    readOnly={!offered}
                    tabIndex={offered ? undefined : -1}
                    {...register(`variants.${index}.stock`, { valueAsNumber: true })}
                    className="h-8 w-full min-w-0 rounded-md border bg-background px-2 text-sm read-only:opacity-40"
                    placeholder="0"
                  />
                </div>
                {errors.variants?.[index]?.stock && <p className="text-xs text-red-500">{errors.variants[index]?.stock?.message}</p>}
              </div>
            );
          })}
        </div>
        {(errors.variants?.root?.message || errors.variants?.message) && (
          <p className="mt-1 text-sm text-red-500">{errors.variants?.root?.message ?? errors.variants?.message}</p>
        )}
      </div>

      <SizeChartFields category={category} sizes={offeredSizes} initial={product?.sizeChart} draft={sizeChart} onChange={setSizeChart} />

      <div className="flex justify-end border-t pt-4 md:col-span-2">
      <button
        type="submit"
        className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isSubmitting}
      >
        {isSubmitting ? (product ? "Updating..." : "Adding...") : product ? "Update Product" : "Add Product"}
      </button>
      </div>
    </form>
  );
}
