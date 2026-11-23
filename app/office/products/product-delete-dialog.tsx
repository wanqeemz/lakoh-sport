"use client";

import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { deleteProduct } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-error";
import { useRouter } from "next/navigation";

type Product = {
  id: number;
  name: string;
};

type ProductDeleteDialogProps = {
  product: Product;
};

export function ProductDeleteDialog({
  product,
}: ProductDeleteDialogProps) {
  const [open, setOpen] = useState(false);

  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    try {
        setIsDeleting(true);

        await deleteProduct(product.id);

        toast.add({
        title: "Success",
        type: "success",
        description: "Product deleted successfully",
        });

        setOpen(false);
        router.refresh();
    } catch (error) {
        console.error(error);

        if (error instanceof ApiError) {
        toast.add({
            title: "Error",
            type: "error",
            description: "Failed to delete product",
        });

        return;
        }

        toast.add({
        title: "Error",
        type: "error",
        description: "Something went wrong",
        });
    } finally {
        setIsDeleting(false);
    }
  }   

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="destructive">
            Delete
          </Button>
        }
      />

      <DialogContent>
        
        <DialogHeader>
          <DialogTitle>
            Delete Product
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">

          <p>
            Are you sure you want to delete{" "}
            <strong>{product.name}</strong>?
          </p>

          <div className="flex justify-end gap-2">

            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>

            
            <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isDeleting}
            >
            {/* {isDeleting ? "Deleting..." : "Delete"} */}
            Delete
            </Button>

          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}