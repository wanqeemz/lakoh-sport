"use client";

import { useCartStore } from "@/lib/store/cart-store";
import { assetUrl, cartLine, cartSubtotal, summarizeSizes } from "@/lib/custom-jersey";
import { designForRequest, designStyle, imageCount, styleLabel } from "@/lib/jersey-design";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createOrder, OrderApiError } from "@/lib/api/orders";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast"

import { sizeLabel } from "@/lib/api/products";
import {
  checkoutSchema,
  type CheckoutFormData,
} from "@/lib/validations/checkout.schema";

export default function CheckoutPage() {

//   const onSubmit = (data: CheckoutFormData) => {
//     console.log("Checkout data:", data);
//   }; 
  
  const router = useRouter();
  const clearCart = useCartStore((state) => state.clearCart);
  const [submitError, setSubmitError] = useState("");

  const onSubmit = async (data: CheckoutFormData) => {

    
    const token = localStorage.getItem("customerToken");

    if (!token) {
      router.push("/login");
      return;
    }


    setSubmitError("");
    try {
        
        
        const orderItems = items.map((item) => {
          if (item.type === "CUSTOM_JERSEY") {
            return {
              type: "CUSTOM_JERSEY" as const,
              design: designForRequest(item.design),
              previewUploadId: item.previewUploadId,
              players: item.players,
            };
          }

          return {
            productId: item.productId,
            quantity: item.quantity,
            size: item.size,
          };
        });

        const order = await createOrder(token, orderItems, {
  address: data.address,
  postcode: data.postcode,
  city: data.city,
  state: data.state,
});


        if (!Number.isSafeInteger(order?.data?.id) || order.data.id <= 0) {
          throw new Error("The server returned an invalid order. Please check your order history before trying again.");
        }
        clearCart();

        // router.push("/dashboard");
        
        toast.add({
            title: "Order has been placed",
            description: "Success",
            type: "success",
        });
        router.push(`/payment/${order.data.id}`);

    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to place your order. Please try again.";
        setSubmitError(message);
        toast.add({ title: "Unable to place order", description: message, type: "error" });
        if (error instanceof OrderApiError && error.status === 401) {
          localStorage.removeItem("customerToken");
          router.push("/login");
        }
    }
  };

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    } = useForm<CheckoutFormData>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
        address: "",
        postcode: "",
        city: "",
        state: "",
    },
  });

  const items = useCartStore((state) => state.items);

  const total = cartSubtotal(items);

  const [customer, setCustomer] = useState<{
    name: string;
    email: string;
    phone: string | null;
  } | null>(null);

  useEffect(() => {
    const storedCustomer = localStorage.getItem("customer");

    if (!storedCustomer) {
        return;
    }

    try {
        const parsedCustomer = JSON.parse(storedCustomer);

        setCustomer({
            name: parsedCustomer.name ?? "",
            email: parsedCustomer.email ?? "",
            phone: parsedCustomer.phone ?? "",
        });
    } catch {
        console.error("Failed to load customer information");
    }
    }, []);

  return (
    <main className="min-h-screen bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">
            Checkout
          </h1>

          <p className="mt-2 text-muted-foreground">
            Complete your information and review your order.
          </p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border bg-background p-10 text-center">
            <p className="text-muted-foreground">
              Your cart is empty.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-8 lg:grid-cols-[1fr_420px]">
            {/* Left - Customer Information */}
            <div className="space-y-6">
              {/* Contact Information */}
              <section className="rounded-xl border bg-background p-6 shadow-sm">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold">
                    Contact Information
                  </h2>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Enter your contact details for order updates.
                  </p>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="name">
                      Full Name
                    </Label>

                    <Input
                      id="name"
                      placeholder="Enter your full name"
                      value={customer?.name ?? ""}
                      disabled
                    />
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="email">
                        Email
                      </Label>

                      <Input
                        id="email"
                        type="email"
                        placeholder="you@example.com"
                        value={customer?.email ?? ""}
                        disabled
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">
                        Phone Number
                      </Label>

                      <Input
                        id="phone"
                        placeholder="012-3456789"
                        value={customer?.phone ?? ""}
                        disabled
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Delivery Address */}
              <section className="rounded-xl border bg-background p-6 shadow-sm">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold">
                    Delivery Address
                  </h2>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Where should we deliver your order?
                  </p>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="address">
                      Address
                    </Label>

                    <Input
                    id="address"
                    placeholder="House number, street name"
                    {...register("address")}
                    />

                    {errors.address && (
                    <p className="text-sm text-destructive">
                        {errors.address.message}
                    </p>
                    )}
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="postcode">
                        Postcode
                      </Label>

                      <Input
                        id="postcode"
                        placeholder="71000"
                        inputMode="numeric"
                        {...register("postcode")}
                        />

                        {errors.postcode && (
                        <p className="text-sm text-destructive">
                            {errors.postcode.message}
                        </p>
                        )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="city">
                        City
                      </Label>

                      <Input
                        id="city"
                        placeholder="Port Dickson"
                        {...register("city")}
                        />

                        {errors.city && (
                        <p className="text-sm text-destructive">
                            {errors.city.message}
                        </p>
                        )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="state">
                      State
                    </Label>

                    <Input
                    id="state"
                    placeholder="Negeri Sembilan"
                    {...register("state")}
                    />

                    {errors.state && (
                    <p className="text-sm text-destructive">
                        {errors.state.message}
                    </p>
                    )}
                  </div>
                </div>
              </section>
            </div>

            {/* Right - Order Summary */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <section className="rounded-xl border bg-background p-6 shadow-sm">
                <h2 className="text-lg font-semibold">
                  Order Summary
                </h2>

                <div className="mt-6 space-y-5">
                  {items.map((item) => (
                    <div
                      key={
                        item.type === "CUSTOM_JERSEY"
                          ? item.cartItemId
                          : `${item.productId}-${item.size}`
                      }
                      className="flex gap-4"
                    >
                      {item.image ? (
                        <img
                          src={assetUrl(item.image)!}
                          alt={item.name}
                          className="h-16 w-16 rounded-lg bg-muted object-contain"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-lg bg-muted" />
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {item.name}
                        </p>

                        {item.type === "CUSTOM_JERSEY" ? (
                          <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                            <p>{styleLabel(designStyle(item.design))} · {imageCount(item.design)} image{imageCount(item.design) === 1 ? "" : "s"}</p>
                            <p>{summarizeSizes(item.players.map((player) => player.size))}</p>
                            <p>
                              {item.players
                                .map((player) => [player.name, player.number && `#${player.number}`].filter(Boolean).join(" ") || "No name")
                                .join(", ")}
                            </p>
                          </div>
                        ) : (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Size: {sizeLabel(item.size)}
                          </p>
                        )}

                        <p className="text-sm text-muted-foreground">
                          Quantity: {cartLine(item, items).quantity} × RM {cartLine(item, items).unitPrice.toFixed(2)}
                        </p>
                      </div>

                      <p className="font-medium">
                        RM{" "}
                        {cartLine(item, items).total.toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>

                <Separator className="my-6" />

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Subtotal
                  </span>

                  <span>
                    RM {total.toFixed(2)}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Delivery
                  </span>

                  <span className="text-sm">
                    Calculated later
                  </span>
                </div>

                <Separator className="my-6" />

                <div className="flex items-center justify-between text-lg font-bold">
                  <span>Total</span>

                  <span>
                    RM {total.toFixed(2)}
                  </span>
                </div>

                {submitError && <p className="mt-4 text-sm text-destructive" role="alert">{submitError}</p>}

                <Button
                disabled={isSubmitting}
                type="submit"
                variant="brand"
                className="mt-6 w-full"
                size="lg"
                >
                {isSubmitting ? "Placing Order..." : "Place Order"}
                </Button>

                <p className="mt-3 text-center text-xs text-muted-foreground">
                  By placing your order, you agree to our
                  terms and conditions.
                </p>
              </section>
            </aside>
          </form>
        )}
      </div>
    </main>
  );
}