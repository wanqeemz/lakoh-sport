"use client";
// HALAMAN CHECKOUT: alamat penghantaran, kos penghantaran, kod promo dan buat pesanan.
// Selepas pesanan dibuat, pelanggan dibawa ke halaman bayaran.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CreditCard, History, ImageOff, Loader2, Lock, LogIn, MapPin, Pencil, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";

import { CustomerAvatar } from "@/components/account/account-shell";
import { CheckoutSteps } from "@/components/shop/checkout-steps";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { sizeLabel } from "@/lib/api/products";
import { createOrder, getMyOrders, OrderApiError } from "@/lib/api/orders";
import { PromoCodeField } from "@/components/shop/promo-code-field";
import type { PromoCheck } from "@/lib/api/promo";
import { formatKg, getShippingRates, quoteShipping, type ShippingQuote, type ShippingRates } from "@/lib/api/shipping";
import type { Order } from "@/lib/types/order";
import { assetUrl, cartLine, cartSubtotal, summarizeSizes } from "@/lib/custom-jersey";
import { designForRequest, designStyle, imageCount, printsNames, styleLabel } from "@/lib/jersey-design";
import { useCartStore } from "@/lib/store/cart-store";
import { teamSizeSummary } from "@/lib/team-order";
import { hasCartItemId } from "@/lib/types/cart";
import { checkoutSchema, type CheckoutFormData } from "@/lib/validations/checkout.schema";
import { cn } from "@/lib/utils";
import { PaymentMethodPicker, usePaymentChoice } from "@/components/payments/payment-methods";
import { BlurImage } from "@/components/products/blur-image";
import { teamArtworkOf, teamArtworkSummary } from "@/lib/team-order";

// money: format RM untuk paparan (Intl.NumberFormat, mata wang MYR).
const money = (value: number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(value);

const MALAYSIAN_STATES = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu",
  "W.P. Kuala Lumpur",
  "W.P. Labuan",
  "W.P. Putrajaya",
];

type StoredCustomer = { name: string; email: string; phone: string | null; avatarUrl: string | null };

// Cart and login live in this browser's storage: read them on the client only.
const subscribeNothing = () => () => {};
// useIsClient: true hanya di pelayar, supaya bahagian yang membaca localStorage tidak dirender di server (elak ralat hydration).
const useIsClient = () => useSyncExternalStore(subscribeNothing, () => true, () => false);
// FUNGSI: readStored - status log masuk dan profil pelanggan dari localStorage, untuk mengisi borang secara automatik.
function readStored(): string {
  try {
    return `${localStorage.getItem("customerToken") ? "1" : "0"}|${localStorage.getItem("customer") ?? ""}`;
  } catch {
    return "0|";
  }
}

// Satu bahagian borang checkout (bertajuk dan bernombor).
// KOMPONEN: Section - satu bahagian bernombor dalam checkout (1 Delivery, 2 Payment ...).
function Section({ step, icon: Icon, title, description, action, children }: { step: number; icon: typeof UserRound; title: string; description: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card shadow-sm">
      <div className="flex items-start gap-4 border-b px-5 py-4 sm:px-6">
        <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink text-brand">
          <Icon className="size-5" />
          <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-brand-foreground ring-2 ring-card">
            {step}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-2xl font-bold uppercase leading-tight">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

// KOMPONEN: FieldError - mesej ralat di bawah medan borang yang salah.
function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

// Komponen utama halaman checkout.
/**
 * HALAMAN /checkout
 * ALIRAN:
 *   1. Mesti log masuk dan troli tidak kosong.
 *   2. Alamat diisi automatik daripada pesanan terakhir; pelanggan boleh guna alamat lain.
 *   3. Bila negeri dipilih, kos penghantaran diminta daripada server (quoteShipping) ikut zon dan berat troli.
 *   4. Kod promo boleh disemak sebelum membuat pesanan.
 *   5. Place order: borang disemak (React Hook Form + Zod), pesanan dicipta (createOrder), troli dikosongkan,
 *      dan pelanggan dibawa ke /payment/:id untuk membayar.
 * Jumlah yang ditunjukkan di sini ialah ANGGARAN; jumlah sebenar dikira oleh server semasa pesanan dibuat.
 */
export default function CheckoutPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const stored = useSyncExternalStore(subscribeNothing, readStored, () => "0|");
  const items = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clearCart);
  const [submitError, setSubmitError] = useState("");
  // Cara bayar yang dipilih (kad atau QR), dibawa ke halaman bayaran.
  const payment = usePaymentChoice(null);

  const loggedIn = stored.startsWith("1");
  let customer: StoredCustomer | null = null;
  try {
    const raw = stored.slice(2);
    if (raw) {
      const parsed = JSON.parse(raw);
      customer = { name: parsed.name ?? "", email: parsed.email ?? "", phone: parsed.phone ?? null, avatarUrl: parsed.avatarUrl ?? null };
    }
  } catch {}

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormData>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { name: "", phone: "", address: "", postcode: "", city: "", state: "", notes: "" },
  });

  // Fill in the recipient from the account and the address from the last order.
  const [prefilledFrom, setPrefilledFrom] = useState<string | null>(null);
  const prefilled = useRef(false);
  useEffect(() => {
    if (!isClient || prefilled.current) return;
    prefilled.current = true;
    const fill = (field: keyof CheckoutFormData, value: string | null | undefined) => {
      if (value && !getValues(field)) setValue(field, value, { shouldValidate: false });
    };
    fill("name", customer?.name);
    fill("phone", customer?.phone);

    const token = localStorage.getItem("customerToken");
    if (!token) return;
    getMyOrders(token, 1, 10)
      .then((result) => {
        const last = (result.data as Order[]).find((order) => order.shippingAddress);
        if (!last || getValues("address")) return;
        fill("name", last.shippingName);
        fill("phone", last.shippingPhone);
        fill("address", last.shippingAddress);
        fill("postcode", last.shippingPostcode);
        fill("city", last.shippingCity);
        // Older orders were typed by hand ("Kelantan Darul Naim"): match the start of the name.
        const typed = last.shippingState?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
        const state = MALAYSIAN_STATES.find((name) => {
          const key = name.toLowerCase().replace(/^w\.p\.\s*/, "").replace(/[^a-z]/g, "");
          return typed === key || typed.startsWith(key) || typed.includes(key);
        });
        if (state) fill("state", state);
        setPrefilledFrom(last.orderNumber);
      })
      .catch(() => {});
  }, [isClient, customer?.name, customer?.phone, getValues, setValue]);

  // Kosongkan alamat yang diisi.
  // FUNGSI: clearAddress - kosongkan alamat yang diisi automatik bila pelanggan memilih "Use a different address".
  function clearAddress() {
    for (const field of ["address", "postcode", "city", "state"] as const) setValue(field, "");
    setPrefilledFrom(null);
  }

  const cartItems = isClient ? items : [];
  const subtotal = cartSubtotal(cartItems);
  const pieces = cartItems.reduce((sum, item) => sum + cartLine(item, cartItems).quantity, 0);

  // Delivery charge for the chosen state (the server works it out, same as when ordering).
  const chosenState = useWatch({ control, name: "state" });
  const cartKey = JSON.stringify(cartItems.map((item) => (hasCartItemId(item) ? [item.type, item.players.length] : [item.productId, item.quantity])));
  const [shipping, setShipping] = useState<{ key: string; quote: ShippingQuote | null; error: boolean } | null>(null);
  const shippingKey = `${chosenState}|${cartKey}`;
  useEffect(() => {
    if (!chosenState || !cartItems.length) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      quoteShipping(chosenState, cartItems, controller.signal)
        .then((quote) => setShipping({ key: shippingKey, quote, error: false }))
        .catch(() => {
          if (!controller.signal.aborted) setShipping({ key: shippingKey, quote: null, error: true });
        });
    }, 150);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey stands for the cart contents
  }, [chosenState, cartKey]);
  const current = shipping?.key === shippingKey ? shipping : null;
  const shippingQuoteNow = chosenState ? current?.quote ?? null : null;
  const shippingLoading = !!chosenState && !current;
  // Promo code: money off the items only (the server checks it again when the order is placed).
  const [promo, setPromo] = useState<PromoCheck | null>(null);
  const discount = promo ? Math.min(promo.discount, subtotal) : 0;
  const total = subtotal - discount + (shippingQuoteNow?.fee ?? 0);

  const [rates, setRates] = useState<ShippingRates | null>(null);
  useEffect(() => {
    getShippingRates().then(setRates).catch(() => {});
  }, []);
  const freeGap = rates?.freeShippingMin != null && subtotal < rates.freeShippingMin ? rates.freeShippingMin - subtotal : null;

  // Bila 'Place order' ditekan: hantar pesanan ke backend, kosongkan troli,
  // kemudian pergi ke halaman bayaran.
  /**
   * onSubmit: dipanggil bila Place order ditekan dan borang sah.
   * Token tiada -> ke log masuk. Pesanan berjaya -> kosongkan troli -> ke halaman bayaran.
   * Token tamat (401) -> buang token dan minta log masuk semula.
   */
  const onSubmit = async (data: CheckoutFormData) => {
    const token = localStorage.getItem("customerToken");
    if (!token) {
      router.push("/login?redirect=/checkout");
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
        if (item.type === "TEAM_ORDER") {
          return {
            type: "TEAM_ORDER" as const,
            productId: item.productId,
            ...(item.color ? { color: item.color } : {}),
            players: item.players,
            ...(teamArtworkOf(item).length
              ? { artwork: teamArtworkOf(item).filter((art) => art.uploadId).map((art) => ({ placement: art.placement, uploadId: art.uploadId!, ...(art.note?.trim() ? { note: art.note.trim() } : {}) })) }
              : {}),
            ...(item.notes?.trim() ? { notes: item.notes.trim() } : {}),
          };
        }
        return { productId: item.productId, quantity: item.quantity, size: item.size, ...(item.color ? { color: item.color } : {}) };
      });

      const order = await createOrder(token, orderItems, {
        name: data.name,
        phone: data.phone,
        notes: data.notes || undefined,
        address: data.address,
        postcode: data.postcode,
        city: data.city,
        state: data.state,
      }, promo?.code);

      if (!Number.isSafeInteger(order?.data?.id) || order.data.id <= 0) {
        throw new Error("The server returned an invalid order. Please check your order history before trying again.");
      }
      clearCart();
      toast.add({ title: "Order placed", description: "Continue to payment to confirm it.", type: "success" });
      router.push(`/payment/${order.data.id}?method=${encodeURIComponent(payment.method)}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to place your order. Please try again.";
      setSubmitError(message);
      toast.add({ title: "Unable to place order", description: message, type: "error" });
      if (error instanceof OrderApiError && error.status === 401) {
        localStorage.removeItem("customerToken");
        router.push("/login?redirect=/checkout");
      }
    }
  };

  const fieldClass = "h-11";

  return (
    <main className="w-full">
      {/* Header */}
      <section className="bg-stadium">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10 md:flex-row md:items-end md:justify-between">
          <div>
            <Link href="/cart" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink-foreground">
              <ArrowLeft className="size-4" /> Back to cart
            </Link>
            <h1 className="text-display text-5xl font-extrabold sm:text-6xl">
              Check<span className="text-brand">out</span>
            </h1>
            <p className="mt-2 text-ink-muted">Almost there. Tell us where to send your order.</p>
          </div>
          <CheckoutSteps current={1} />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        {!isClient ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-5">
              {[0, 1, 2].map((key) => (
                <div key={key} className="h-44 animate-pulse rounded-2xl border bg-card" />
              ))}
            </div>
            <div className="h-96 animate-pulse rounded-2xl border bg-card" />
          </div>
        ) : cartItems.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-3xl border bg-card px-6 py-14 text-center shadow-sm">
            <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand/20">
              <ShoppingBag className="size-9 text-ink" strokeWidth={1.6} />
            </span>
            <h2 className="mt-6 font-heading text-3xl font-bold uppercase">Nothing to check out</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Your cart is empty. Add something from the shop first.</p>
            <Button className="mt-7 h-11 px-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/products" />}>
              Go to Shop
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-5">
              {!loggedIn && (
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">
                    <span className="font-semibold">Log in to place your order.</span> Your cart stays here while you sign in.
                  </p>
                  <Button type="button" size="lg" nativeButton={false} render={<Link href="/login?redirect=/checkout" />}>
                    <LogIn className="size-4" /> Log in
                  </Button>
                </div>
              )}

              {/* 1. Contact */}
              <Section
                step={1}
                icon={UserRound}
                title="Contact"
                description="We send order updates to this account."
                action={
                  loggedIn && (
                    <Link href="/profile" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3.5" /> Edit
                    </Link>
                  )
                }
              >
                {loggedIn && customer ? (
                  <div className="flex items-center gap-4">
                    {/* Profile picture (initials when there is none), same as the header. */}
                    <CustomerAvatar
                      name={customer.name}
                      avatarUrl={customer.avatarUrl}
                      className="size-12 bg-brand text-brand-foreground"
                      textClassName="text-lg"
                    />
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-semibold">{customer.name}</p>
                      <p className="truncate text-muted-foreground">{customer.email}</p>
                      {customer.phone && <p className="text-muted-foreground">{customer.phone}</p>}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Log in and your name and email appear here.</p>
                )}
              </Section>

              {/* 2. Delivery */}
              <Section step={2} icon={MapPin} title="Delivery" description="Who receives the parcel, and where should we deliver it?">
                {prefilledFrom && (
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand/15 px-3.5 py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <History className="size-4 text-brand-strong" /> Filled in from your last order ({prefilledFrom}). Check it&apos;s still right.
                    </span>
                    <button type="button" onClick={clearAddress} className="text-xs font-medium underline underline-offset-4">
                      Use a different address
                    </button>
                  </div>
                )}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Recipient name</Label>
                    <Input id="name" className={fieldClass} placeholder="Full name" autoComplete="name" {...register("name")} />
                    <FieldError message={errors.name?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone number</Label>
                    <Input id="phone" type="tel" className={fieldClass} placeholder="012-345 6789" inputMode="tel" autoComplete="tel" {...register("phone")} />
                    <FieldError message={errors.phone?.message ?? undefined} />
                    {!errors.phone && <p className="text-xs text-muted-foreground">The courier calls this number if they can&apos;t find you.</p>}
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="address">Address</Label>
                    <Input id="address" className={fieldClass} placeholder="House number, street, area" autoComplete="street-address" {...register("address")} />
                    <FieldError message={errors.address?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="postcode">Postcode</Label>
                    <Input id="postcode" className={fieldClass} placeholder="71000" inputMode="numeric" maxLength={5} autoComplete="postal-code" {...register("postcode")} />
                    <FieldError message={errors.postcode?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input id="city" className={fieldClass} placeholder="Port Dickson" autoComplete="address-level2" {...register("city")} />
                    <FieldError message={errors.city?.message} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="state">State</Label>
                    <select
                      id="state"
                      autoComplete="address-level1"
                      {...register("state")}
                      className={cn("w-full rounded-lg border border-input bg-transparent px-2.5 text-sm", fieldClass)}
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Choose your state
                      </option>
                      {MALAYSIAN_STATES.map((state) => (
                        <option key={state} value={state}>
                          {state}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.state?.message} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="notes">
                      Order notes <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <textarea
                      id="notes"
                      rows={3}
                      maxLength={500}
                      placeholder="E.g. needed before 15 Dec for our match, or leave the parcel at the guard house"
                      {...register("notes")}
                      className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                    <FieldError message={errors.notes?.message} />
                  </div>
                </div>
              </Section>

              {/* 3. Payment */}
              <Section step={3} icon={CreditCard} title="Payment" description="Choose how to pay. You pay on Stripe's secure page after placing the order.">
                <PaymentMethodPicker methods={payment.methods} value={payment.method} onChange={payment.setMethod} />
                <p className="mt-3 text-xs text-muted-foreground">You can also pay later from My Orders.</p>
              </Section>
            </div>

            {/* Summary */}
            <aside className="space-y-4 lg:sticky lg:top-24">
              <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="flex items-center justify-between bg-ink px-5 py-4 text-ink-foreground">
                  <h2 className="font-heading text-2xl font-bold uppercase">Your order</h2>
                  <Link href="/cart" className="text-xs text-ink-muted underline-offset-4 hover:text-ink-foreground hover:underline">
                    Edit cart
                  </Link>
                </div>

                <ul className="max-h-[360px] divide-y overflow-y-auto px-5">
                  {cartItems.map((item) => {
                    const line = cartLine(item, cartItems);
                    const image = assetUrl(item.image);
                    return (
                      <li key={hasCartItemId(item) ? item.cartItemId : `${item.productId}-${item.color ?? ""}-${item.size}`} className="flex gap-3.5 py-4">
                        <span className="relative shrink-0">
                          <span className="flex size-16 items-center justify-center overflow-hidden rounded-lg border bg-white">
                            {image ? (
                              <BlurImage src={image} alt={item.name} className="h-full w-full" />
                            ) : (
                              <ImageOff className="size-6 text-muted-foreground" />
                            )}
                          </span>
                          <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-brand">
                            {line.quantity}
                          </span>
                        </span>
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="truncate font-semibold">{item.name}</p>
                          {item.type === "CUSTOM_JERSEY" ? (
                            <div className="space-y-0.5 text-xs text-muted-foreground">
                              <p>
                                {styleLabel(designStyle(item.design))} · {imageCount(item.design)} image{imageCount(item.design) === 1 ? "" : "s"}
                              </p>
                              {item.fabric && (
                                <p>
                                  Fabric: <span className="font-medium text-foreground">{item.fabric.name}</span>
                                  {item.fabric.surcharge > 0 && ` (+RM ${item.fabric.surcharge.toFixed(2)} each)`}
                                </p>
                              )}
                              <p>{summarizeSizes(item.players.map((player) => player.size))}</p>
                              <p className="line-clamp-2">
                                {printsNames(item.design)
                                  ? item.players
                                      .map((player) => [player.name, player.number && `#${player.number}`].filter(Boolean).join(" ") || "No name")
                                      .join(", ")
                                  : "Without name & number"}
                              </p>
                              {item.design.notes?.trim() && <p className="line-clamp-2 italic">Notes: {item.design.notes.trim()}</p>}
                            </div>
                          ) : item.type === "TEAM_ORDER" ? (
                            <div className="space-y-0.5 text-xs text-muted-foreground">
                              <p className="font-medium text-foreground">Team order{item.color ? ` · ${item.color}` : ""} · {teamSizeSummary(item.players)}</p>
                              <p className="line-clamp-2">
                                {item.players.map((player) => [player.name, player.number && `#${player.number}`].filter(Boolean).join(" ") || "No name").join(", ")}
                              </p>
                              {teamArtworkOf(item).length > 0 && <p>Artwork: {teamArtworkSummary(teamArtworkOf(item))}</p>}
                              {item.notes?.trim() && <p className="line-clamp-2 italic">Notes: {item.notes.trim()}</p>}
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">{item.color && <>Color: {item.color} · </>}Size: {sizeLabel(item.size)}</p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {money(line.unitPrice)} × {line.quantity}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold">{money(line.total)}</p>
                      </li>
                    );
                  })}
                </ul>

                <dl className="space-y-2.5 border-t bg-muted/30 px-5 py-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Subtotal ({pieces} item{pieces === 1 ? "" : "s"})</dt>
                    <dd>{money(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">
                      Delivery
                      {shippingQuoteNow && (
                        <span className="block text-xs">
                          {shippingQuoteNow.zoneLabel} · {formatKg(shippingQuoteNow.grams)}
                        </span>
                      )}
                    </dt>
                    <dd className="text-right">
                      {!chosenState ? (
                        <span className="text-muted-foreground">Choose your state</span>
                      ) : shippingLoading ? (
                        <Loader2 className="inline size-4 animate-spin text-muted-foreground" />
                      ) : current?.error ? (
                        <span className="text-destructive">Unavailable</span>
                      ) : shippingQuoteNow?.free || shippingQuoteNow?.fee === 0 ? (
                        <span className="font-semibold text-brand-strong">Free</span>
                      ) : (
                        money(shippingQuoteNow?.fee ?? 0)
                      )}
                    </dd>
                  </div>
                  {discount > 0 && promo && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Discount ({promo.code})</dt>
                      <dd className="font-semibold text-brand-strong">− {money(discount)}</dd>
                    </div>
                  )}
                  {freeGap !== null && (
                    <p className="rounded-md bg-brand/15 px-2.5 py-1.5 text-xs">
                      Add <span className="font-semibold">{money(freeGap)}</span> more for free delivery.
                    </p>
                  )}
                  <div className="flex items-end justify-between border-t pt-3">
                    <dt className="font-semibold">Total</dt>
                    <dd className="font-heading text-3xl font-extrabold leading-none">{money(total)}</dd>
                  </div>
                </dl>

                <div className="space-y-3 p-5">
                  <PromoCodeField subtotal={subtotal} applied={promo} onChange={setPromo} disabled={isSubmitting} />
                  {submitError && (
                    <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
                      {submitError}
                    </p>
                  )}
                  <Button type="submit" variant="brand" size="lg" className="h-12 w-full text-base" disabled={isSubmitting || shippingLoading}>
                    {isSubmitting ? <Loader2 className="size-5 animate-spin" /> : <Lock className="size-4" />}
                    {isSubmitting ? "Placing order…" : chosenState ? `Place order · ${money(total)}` : "Place order"}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    By placing your order, you agree to our{" "}
                    <Link href="/terms" target="_blank" className="underline underline-offset-4 hover:text-foreground">
                      terms and conditions
                    </Link>
                    .
                  </p>
                </div>
              </div>

              <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="size-4 text-brand-strong" /> Your payment is handled securely by Stripe
              </p>
            </aside>
          </form>
        )}
      </div>
    </main>
  );
}
