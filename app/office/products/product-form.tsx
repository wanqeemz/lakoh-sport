/*

** Before use react hook form and Zod

"use client";

import { useState } from "react";
import { createProduct } from "@/lib/api";
import { useRouter } from "next/navigation";

export function ProductForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    await createProduct({
      name,
      price: Number(price),
    });

    setName("");
    setPrice("");

    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border p-6"
    >
      <div>
        <label className="text-sm font-medium">
          Product Name
        </label>

        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 w-full rounded-md border px-3 py-2"
          placeholder="Custom Football Jersey"
        />
      </div>

      <div>
        <label className="text-sm font-medium">
          Price
        </label>

        <input
          type="number"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="mt-2 w-full rounded-md border px-3 py-2"
          placeholder="89.90"
        />
      </div>

      <button
        type="submit"
        className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/85"
      >
        Add Product
      </button>
    </form>
  );
}
*/

// Use React Hook Form and Zod
"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api-error";
import { useState } from "react";

import { 
  createProduct,
  updateProduct,
  uploadProductImage
} from "@/lib/api";

import {
  productSchema,
  ProductFormData,
} from "@/lib/validations/product.schema";

import type { Product } from "@/lib/types/product";

type ProductFormProps = {
  product?: Product;
  onSuccess?: () => void;
};

export function ProductForm({ product,onSuccess, }: ProductFormProps) {
 
  const router = useRouter();

  const [imageFile, setImageFile] = useState<File | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? "",
      price: product ? Number(product.price) : 0,

      variants: [
        {
          size: "S",
          stock:
            product?.variants?.find((v) => v.size === "S")?.stock ?? 0,
        },
        {
          size: "M",
          stock:
            product?.variants?.find((v) => v.size === "M")?.stock ?? 0,
        },
        {
          size: "L",
          stock:
            product?.variants?.find((v) => v.size === "L")?.stock ?? 0,
        },
        {
          size: "XL",
          stock:
            product?.variants?.find((v) => v.size === "XL")?.stock ?? 0,
        },
      ],
    },
  });

  async function onSubmit(data: ProductFormData) {
    try {
      
      // let imageUrl: string | undefined;
      let imageUrl = product?.image ?? undefined;

      if (imageFile) {
        const response = await uploadProductImage(imageFile);

        imageUrl = response.data.imageUrl;
      }

      if (product) {
        // await updateProduct(product.id, data);
        await updateProduct(product.id, { ...data, image: imageUrl, });

        toast.add({
          title: "Success",
          type: "success",
          description: "Product updated successfully",
        });

      } else {
        // await createProduct(data);
        await createProduct({...data, image: imageUrl,});

        toast.add({
          title: "Success",
          type: "success",
          description: "Product created successfully",
        });
        
      }
      
      onSuccess?.();
      reset();
      router.refresh();

    } catch (error) {
      console.error(error);

      if (error instanceof ApiError) {
        toast.add({
          title: "Error",
          type: "error",
          description: "Failed to create product",
        })
        return;
      }

      toast.add({
        title: "Error",
        type: "error",
        description: "Something went wrong",
      })

    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border p-6"
    >
      <div>
        <label className="text-sm font-medium">
          Product Name
        </label>

        <input
          type="text"
          {...register("name")}
          className="mt-2 w-full rounded-md border px-3 py-2"
          placeholder="Custom Football Jersey"
        />

        {errors.name && (
          <p className="mt-1 text-sm text-red-500">
            {errors.name.message}
          </p>
        )}
      </div>

      <div>
        <label className="text-sm font-medium">
          Price
        </label>

        <input
          type="number"
          step="0.01"
          {...register("price", {
            valueAsNumber: true,
          })}
          className="mt-2 w-full rounded-md border px-3 py-2"
          placeholder="89.90"
        />

        {errors.price && (
          <p className="mt-1 text-sm text-red-500">
            {errors.price.message}
          </p>
        )}
      </div>

      <div>
        <label className="text-sm font-medium">
          Product Image
        </label>

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            setImageFile(file);
          }}
          className="mt-2 w-full rounded-md border px-3 py-2"
        />
      </div>

      <div>
        <label className="text-sm font-medium">
          Sizes & Stock
        </label>

        <div className="mt-2 space-y-3">
          {[
            { size: "S", index: 0 },
            { size: "M", index: 1 },
            { size: "L", index: 2 },
            { size: "XL", index: 3 },
          ].map((item) => (
            <div
              key={item.size}
              className="flex items-center gap-3"
            >
              <div className="w-16 rounded-md border px-3 py-2 text-center font-medium">
                {item.size}
              </div>

              <input
                type="number"
                min="0"
                {...register(`variants.${item.index}.stock`, {
                  valueAsNumber: true,
                })}
                className="w-full rounded-md border px-3 py-2"
                placeholder="Stock"
              />

              {errors.variants?.[item.index]?.stock && (
                <p className="text-sm text-red-500">
                  {errors.variants[item.index]?.stock?.message}
                </p>
              )}
            </div>
          ))}
        </div>

        {errors.variants?.root?.message && (
          <p className="mt-1 text-sm text-red-500">
            {errors.variants.root.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isSubmitting}
      >
        {isSubmitting
          ? product
            ? "Updating..."
            : "Adding..."
          : product
            ? "Update Product"
            : "Add Product"}
      </button>
    </form>
  );
}