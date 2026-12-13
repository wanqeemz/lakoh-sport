"use client";
// DIALOG TAMBAH PRODUK baru.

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
import { Plus } from "lucide-react";
// import { useRouter } from "next/navigation";

export function ProductDialog() {

  const [open, setOpen] = useState(false);
  // const router = useRouter();

  return (
    // <Dialog>
    <Dialog open={open} onOpenChange={setOpen}>
    
      {/* <DialogTrigger asChild>
        <Button>
          Add Product
        </Button>
      </DialogTrigger> */}

      <DialogTrigger render={<Button>
            <Plus className="size-4" />
            Add Product
          </Button>} />

      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            Add Product
          </DialogTitle>
        </DialogHeader>

        {/* <ProductForm /> */}
        <ProductForm onSuccess={() => setOpen(false)}/>
        
      </DialogContent>
    </Dialog>
  );
}