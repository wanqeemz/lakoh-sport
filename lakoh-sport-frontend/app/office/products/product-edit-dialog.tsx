"use client";
// DIALOG EDIT PRODUK.

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { ProductForm } from "./product-form";
import { useState } from "react";
import type { Product } from "@/lib/types/product";

type ProductEditDialogProps = {
  product: Product;
};

export function ProductEditDialog({
  product,
}: ProductEditDialogProps) {
  
  const [open, setOpen] = useState(false);

  return (
    // <Dialog>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline">
            Edit
          </Button>
        }
      />

      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        
        <DialogHeader>
          <DialogTitle>
            Edit Product
          </DialogTitle>
        </DialogHeader>

        {/* <ProductForm product={product} /> */}
        <ProductForm product={product} onSuccess={() => setOpen(false)}/>

      </DialogContent>
    </Dialog>
  );
}