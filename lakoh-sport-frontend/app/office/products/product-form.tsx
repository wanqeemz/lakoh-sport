"use client";
// BORANG PRODUK (tambah dan edit): nama, kategori, harga, gambar, warna, stok setiap saiz
// dan carta saiz.

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-error";
import { createProduct, updateProduct, uploadProductMedia } from "@/lib/api";
import { CATEGORY_LABEL_ONE, PRODUCT_CATEGORIES, compareSizes, isKidsSize, sizeLabel, type ProductCategory } from "@/lib/api/products";
import { addSize, useSizeList } from "@/lib/api/sizes";
import { productSchema, type ProductFormData } from "@/lib/validations/product.schema";
import type { Product } from "@/lib/types/product";
import { cn } from "@/lib/utils";
import { SizeChartFields, sizeChartPayload, type SizeChartDraft } from "./size-chart-fields";
import { galleryProblem, ProductImagesField, savedImages, type ProductImageItem } from "./product-images-field";
import { colorsProblem, ProductColorsField, savedColors, type ColorDraft } from "./product-colors-field";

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

// Sizes & Stock groups. Kids sizes are optional per product.
const SIZE_GROUPS = [
  { key: "adult", label: "Adult", match: (size: string) => size !== "FREE" && !isKidsSize(size) },
  { key: "kids", label: "Kids", match: isKidsSize },
  { key: "free", label: "One size", match: (size: string) => size === "FREE" },
] as const;

/** Waits for the size list (built-in + sizes the office added), then shows the form. */
// Komponen luar: muat senarai saiz dahulu.
export function ProductForm(props: ProductFormProps) {
  const [sizes] = useSizeList();
  if (!sizes) {
    return (
      <p className="flex items-center gap-2 rounded-lg border p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading sizes…
      </p>
    );
  }
  // The product's own sizes stay even if they were removed from the list later.
  const all = [...new Set([...sizes.map((size) => size.code), ...(props.product?.variants ?? []).map((variant) => variant.size), "FREE"])].sort(compareSizes);
  return <ProductFormFields {...props} allSizes={all} />;
}

// Medan-medan borang produk.
function ProductFormFields({ product, onSuccess, allSizes }: ProductFormProps & { allSizes: string[] }) {
  const router = useRouter();
  const [pictures, setPictures] = useState<ProductImageItem[]>(() => savedImages(product));
  const [sizeChart, setSizeChart] = useState<SizeChartDraft | null>(null);
  const [isActive, setIsActive] = useState(product?.isActive !== false);
  // Colours (each with its own photos and stock per size); [] = no colours.
  const [colors, setColors] = useState<ColorDraft[]>(() => savedColors(product));
  // Kids sizes shown in the form (on when the product already has some).
  const [kids, setKids] = useState(() => Boolean(product?.variants?.some((variant) => isKidsSize(variant.size))));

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
      code: product?.code ?? "",
      name: product?.name ?? "",
      category: initialCategory,
      description: product?.description ?? "",
      price: product ? Number(product.price) : 0,
      // Every size; existing ones (or the defaults for a new product) are ticked.
      variants: allSizes.map((size) => {
        // With colours: offered when any colour has the size (stock is per colour).
        const existing = product?.variants?.find((variant) => variant.size === size && !variant.color) ?? product?.variants?.find((variant) => variant.size === size);
        return {
          size,
          offered: product ? !!existing : DEFAULT_SIZES[initialCategory].includes(size),
          stock: existing?.stock ?? 0,
        };
      }),
    },
  });

  const { fields, append } = useFieldArray({ control, name: "variants" });
  const variants = useWatch({ control, name: "variants" });
  const [newSize, setNewSize] = useState({ adult: "", kids: "" });
  const [addingSize, setAddingSize] = useState<"" | "adult" | "kids">("");
  const [sizeError, setSizeError] = useState("");

  /** Add a size to the shop's list (Settings › Product sizes) and tick it here. */
  // Tambah saiz baru (contoh 3XL) terus dari borang.
  async function addNewSize(group: "adult" | "kids") {
    const raw = newSize[group].trim().toUpperCase().replace(/\s+/g, "");
    if (!raw) return;
    const code = group === "kids" ? `${raw.replace(/Y$/, "")}Y` : raw;
    if (group === "kids" && !/^\d{1,2}Y$/.test(code)) return setSizeError("Kids sizes are ages, e.g. 2 or 16.");
    if (group === "adult" && isKidsSize(code)) return setSizeError("Add ages under Kids.");
    setSizeError("");
    const existing = fields.findIndex((item) => item.size === code);
    if (existing >= 0) {
      setValue(`variants.${existing}.offered`, true);
      setNewSize((current) => ({ ...current, [group]: "" }));
      return;
    }
    setAddingSize(group);
    try {
      await addSize(code);
      append({ size: code, offered: true, stock: 0 });
      setNewSize((current) => ({ ...current, [group]: "" }));
      toast.add({ title: "Size added", description: `${code} is now available for every product.`, type: "success" });
    } catch (error) {
      // Already in the list (added elsewhere): just use it.
      if (error instanceof Error && /already in the list/.test(error.message)) {
        append({ size: code, offered: true, stock: 0 });
        setNewSize((current) => ({ ...current, [group]: "" }));
      } else {
        setSizeError(error instanceof Error ? error.message : "Unable to add the size");
      }
    } finally {
      setAddingSize("");
    }
  }
  const category = useWatch({ control, name: "category" });
  const offeredSizes = (variants ?? []).filter((variant) => variant.offered).map((variant) => variant.size);
  const sortedOffered = [...offeredSizes].sort(compareSizes);
  const hasColors = colors.length > 0;

  // Switching colours on: the first colour starts with the stock entered per size.
  function changeColors(next: ColorDraft[]) {
    if (!colors.length && next.length === 1) {
      next = [{ ...next[0]!, stock: Object.fromEntries((variants ?? []).filter((variant) => variant.offered).map((variant) => [variant.size, Number(variant.stock) || 0])) }];
    }
    setColors(next);
  }
  const setColorStock = (key: string, size: string, value: string) =>
    setColors((current) => current.map((color) => (color.key === key ? { ...color, stock: { ...color.stock, [size]: Math.max(0, Math.floor(Number(value) || 0)) } } : color)));

  // New product: switching the category switches the default sizes.
  function onCategoryChange(category: ProductCategory) {
    if (product) return;
    fields.forEach((item, index) => setValue(`variants.${index}.offered`, DEFAULT_SIZES[category].includes(item.size)));
  }

  // Bila borang disimpan: semak gambar dan warna, kemudian hantar ke backend.
  async function onSubmit(data: ProductFormData) {
    try {
      const problem = galleryProblem(pictures);
      if (problem) {
        toast.add({ title: "Check the photos", type: "error", description: problem });
        return;
      }
      const colorProblem = colorsProblem(colors);
      if (colorProblem) {
        toast.add({ title: "Check the colors", type: "error", description: colorProblem });
        return;
      }
      // Upload the newly chosen photos and videos, keeping the gallery order.
      const images: string[] = [];
      for (const picture of pictures) {
        images.push(picture.file ? (await uploadProductMedia(picture.file)).data.url : picture.url);
      }
      const savedColorList: { name: string; hex: string; images: string[]; stock: Record<string, number> }[] = [];
      for (const color of colors) {
        const colorImages: string[] = [];
        for (const picture of color.pictures) colorImages.push(picture.file ? (await uploadProductMedia(picture.file)).data.url : picture.url);
        savedColorList.push({ name: color.name.trim().replace(/\s+/g, " "), hex: color.hex, images: colorImages, stock: color.stock });
      }
      const offered = data.variants.filter((variant) => variant.offered);

      // The stock this form was opened with, so sales made meanwhile are kept (the backend applies only the change).
      // Stok semasa borang dibuka: jika ada jualan ketika borang terbuka, ia tidak ditimpa.
      const seen = (color: string, size: string) => {
        const seenStock = product?.variants?.find((variant) => (variant.color ?? "") === color && variant.size === size)?.stock;
        return seenStock === undefined ? {} : { seenStock };
      };

      const payload = {
        code: data.code.trim() || null,
        name: data.name,
        category: data.category,
        description: data.description || null,
        price: data.price,
        image: images[0],
        images,
        colors: savedColorList.map(({ name, hex, images }) => ({ name, hex, images })),
        isActive,
        // Jersey / pants: this product's own size chart (other kinds have none).
        sizeChart: data.category === "JERSEY" || data.category === "PANTS" ? sizeChartPayload(sizeChart, offeredSizes) : null,
        // With colours: one line per colour and size.
        variants: savedColorList.length
          ? savedColorList.flatMap((color) => offered.map(({ size }) => ({ color: color.name, size, stock: color.stock[size] ?? 0, ...seen(color.name, size) })))
          : offered.map(({ size, stock }) => ({ size, stock, ...seen("", size) })),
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
      if (!product) {
        setPictures([]);
        setColors([]);
      }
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

      <div>
        <label className="text-sm font-medium" htmlFor="product-code">
          Jersey / product code <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <input id="product-code" type="text" maxLength={40} {...register("code")} className={cn(field, "uppercase placeholder:normal-case")} placeholder="e.g. PC 01" />
        <p className="mt-1 text-xs text-muted-foreground">Shown as &ldquo;Jersey code&rdquo; on jerseys (Product code on other items) and on invoices when filled in; leave empty to hide it.</p>
        {errors.code && <p className="mt-1 text-sm text-red-500">{errors.code.message}</p>}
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

      <ProductColorsField colors={colors} onChange={changeColors} />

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
        <p className="text-xs text-muted-foreground">
          {hasColors
            ? "Tick the sizes this product comes in, then enter the stock of each color below."
            : "Tick the sizes this product comes in and enter the stock for each. Free size = one size fits all (socks, accessories)."}
        </p>
        <div className="mt-3 space-y-4">
          {SIZE_GROUPS.map((group) => (
            <div key={group.key}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                  {group.key === "kids" && <span className="ml-1 font-normal normal-case tracking-normal">(by age, 4–14 years)</span>}
                </p>
                {group.key === "kids" && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={kids}
                      onChange={(event) => {
                        setKids(event.target.checked);
                        // Turning kids sizes off removes them from the product.
                        if (!event.target.checked) fields.forEach((item, index) => isKidsSize(item.size) && setValue(`variants.${index}.offered`, false));
                      }}
                    />
                    Sell kids sizes
                  </label>
                )}
              </div>
              {group.key === "kids" && !kids ? (
                <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">Tick “Sell kids sizes” to add stock for children (4Y–14Y).</p>
              ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {fields.map((item, index) => ({ size: item.size, index, key: item.id })).filter((item) => group.match(item.size)).sort((a, b) => compareSizes(a.size, b.size)).map(({ size, index, key }) => {
            const offered = variants?.[index]?.offered;
            return (
              <div
                key={key}
                className={cn(
                  "min-w-0 space-y-2 rounded-lg border p-2.5 transition-colors",
                  offered ? "border-brand-strong/50 bg-brand/[.06]" : "bg-muted/40"
                )}
              >
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 shrink-0" {...register(`variants.${index}.offered`)} />
                  <span className="truncate">{sizeLabel(size)}</span>
                </label>
                <div className={cn("flex items-center gap-2", hasColors && "hidden")}>
                  <span className="text-xs text-muted-foreground">Stock</span>
                  <input
                    type="number"
                    min="0"
                    aria-label={`Stock for ${sizeLabel(size)}`}
                    readOnly={!offered}
                    tabIndex={offered ? undefined : -1}
                    {...register(`variants.${index}.stock`, { setValueAs: (value) => (value === "" || value === null ? 0 : Number(value)) })}
                    className="h-8 w-full min-w-0 rounded-md border bg-background px-2 text-sm read-only:opacity-40"
                    placeholder="0"
                  />
                </div>
                {errors.variants?.[index]?.stock && <p className="text-xs text-red-500">{errors.variants[index]?.stock?.message}</p>}
              </div>
            );
          })}
              </div>
              )}
              {(group.key === "adult" || (group.key === "kids" && kids)) && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    value={newSize[group.key]}
                    onChange={(event) => setNewSize((current) => ({ ...current, [group.key]: event.target.value }))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void addNewSize(group.key as "adult" | "kids");
                      }
                    }}
                    maxLength={group.key === "kids" ? 3 : 5}
                    inputMode={group.key === "kids" ? "numeric" : "text"}
                    aria-label={group.key === "kids" ? "New kids size (age)" : "New adult size"}
                    placeholder={group.key === "kids" ? "Age, e.g. 16" : "New size, e.g. 3XL"}
                    className="h-8 w-36 rounded-md border bg-background px-2 text-sm uppercase placeholder:normal-case"
                  />
                  <button
                    type="button"
                    disabled={!newSize[group.key].trim() || !!addingSize}
                    onClick={() => void addNewSize(group.key as "adult" | "kids")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                  >
                    {addingSize === group.key ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                    Add size
                  </button>
                </div>
              )}
            </div>
          ))}
          {sizeError && <p className="text-xs text-red-500">{sizeError}</p>}
        </div>
        {hasColors && (
          <div className="mt-4">
            <p className="text-sm font-medium">Stock per color</p>
            {sortedOffered.length ? (
              <div className="mt-2 overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2 text-left font-semibold">Color</th>
                      {sortedOffered.map((size) => (
                        <th key={size} className="px-1.5 py-2 text-center font-semibold">{sizeLabel(size)}</th>
                      ))}
                      <th className="px-2 py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {colors.map((color, index) => (
                      <tr key={color.key}>
                        <td className="px-2.5 py-1.5">
                          <span className="flex items-center gap-2 whitespace-nowrap font-medium">
                            <span className="size-4 shrink-0 rounded-full border" style={{ backgroundColor: color.hex }} />
                            {color.name.trim() || `Color ${index + 1}`}
                          </span>
                        </td>
                        {sortedOffered.map((size) => (
                          <td key={size} className="px-1 py-1.5">
                            <input
                              type="number"
                              min="0"
                              aria-label={`Stock for ${color.name.trim() || `color ${index + 1}`}, ${sizeLabel(size)}`}
                              // Empty instead of 0 (placeholder shows 0), so the admin can type straight away.
                              value={color.stock[size] || ""}
                              placeholder="0"
                              onChange={(event) => setColorStock(color.key, size, event.target.value)}
                              className="h-8 w-14 min-w-0 rounded-md border bg-background px-1 text-center text-sm"
                            />
                          </td>
                        ))}
                        <td className="px-2.5 py-1.5 text-right tabular-nums text-muted-foreground">
                          {sortedOffered.reduce((sum, size) => sum + (color.stock[size] ?? 0), 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">Tick a size above to enter stock per color.</p>
            )}
          </div>
        )}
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
