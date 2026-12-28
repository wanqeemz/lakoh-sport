"use client";
// HALAMAN DESIGNER JERSI 3D: reka jersi baru, buka reka bentuk tersimpan,
// atau ubah jersi dalam troli/pesanan.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { JerseyDesigner, type DesignerInitial, type DesignerMode } from "@/components/jersey/jersey-designer";
import { getSavedDesign, SavedDesignError, type SavedDesign } from "@/lib/api/jersey-designs";
import { getMyOrder } from "@/lib/api/orders";
import { useCartStore } from "@/lib/store/cart-store";
import type { JerseySizeOption } from "@/lib/custom-jersey";
import { isTemplateDesign } from "@/lib/jersey-design";
import type { Order } from "@/lib/types/order";

/**
 * /jersey-designer                     → design a new jersey
 * /jersey-designer?edit=<cartItemId>   → edit a custom jersey in the cart
 * /jersey-designer?order=<id>&item=<id> → edit a custom jersey in an order
 * /jersey-designer?design=<id>         → open a saved design (profile › My Designs)
 */

// KOMPONEN: Message - mesej penuh halaman (contoh "Unable to open this design").
function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      {children && <div className="mt-3 text-sm text-muted-foreground">{children}</div>}
    </main>
  );
}

// KOMPONEN: Loading - ikon berpusing semasa data dimuat.
function Loading() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </main>
  );
}

// Komponen utama: pilih mod designer berdasarkan parameter URL.
// HALAMAN /jersey-designer. Suspense diperlukan oleh Next.js kerana useSearchParams hanya diketahui di pelayar.
export default function JerseyDesignerPage() {
  // The query string is only known in the browser: show the loader until then.
  return (
    <Suspense fallback={<Loading />}>
      <DesignerForUrl />
    </Suspense>
  );
}

// Re-reads the URL on every change, so opening another saved design (or "New design") from the
// designer's own panel swaps the jersey instead of keeping the one already open.
/**
 * KOMPONEN: DesignerForUrl
 * APA: Pilih mod designer daripada alamat (query string):
 *   ?edit=<id troli>           -> ubah jersi custom dalam troli
 *   ?order=<id>&item=<id>      -> ubah jersi dalam pesanan (sebelum pengeluaran)
 *   ?design=<id>               -> buka reka bentuk tersimpan (My Designs)
 *   tiada                      -> reka bentuk baru
 * useSearchParams membaca semula alamat bila ia berubah, jadi memilih reka bentuk lain dari panel terus memaparkannya.
 * key={...}: reka bentuk berbeza = designer baru yang bersih, tiada sisa reka bentuk sebelumnya.
 */
function DesignerForUrl() {
  const params = useSearchParams();
  const cartItemId = params.get("edit");
  const orderId = Number(params.get("order"));
  const itemId = Number(params.get("item"));
  const savedId = Number(params.get("design"));

  // Keys: a different jersey starts from a clean designer, never from the previous one's state.
  if (cartItemId) return <EditCartJersey key={cartItemId} cartItemId={cartItemId} />;
  if (orderId > 0 && itemId > 0) return <EditOrderJersey key={`${orderId}:${itemId}`} orderId={orderId} itemId={itemId} />;
  if (Number.isSafeInteger(savedId) && savedId > 0) return <OpenSavedDesign key={savedId} id={savedId} />;
  return <JerseyDesigner mode={{ kind: "new" }} />;
}

type SavedState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; design: SavedDesign };

// Buka reka bentuk yang disimpan dalam profil.
// KOMPONEN: OpenSavedDesign - muat reka bentuk tersimpan dari server (perlu log masuk) dan buka dalam designer.
function OpenSavedDesign({ id }: { id: number }) {
  const [state, setState] = useState<SavedState>({ status: "loading" });
  const router = useRouter();

  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem("customerToken");
    } catch {}

    if (!token) {
      router.replace(`/login?redirect=${encodeURIComponent(`/jersey-designer?design=${id}`)}`);
      return;
    }

    const controller = new AbortController();
    getSavedDesign(token, id, controller.signal)
      .then((design) => {
        if (!isTemplateDesign(design.design) || !design.players.length) {
          setState({ status: "error", message: "This saved design can't be opened in the designer." });
          return;
        }
        setState({ status: "ready", design });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof SavedDesignError && error.status === 401) {
          router.replace(`/login?redirect=${encodeURIComponent(`/jersey-designer?design=${id}`)}`);
          return;
        }
        setState({ status: "error", message: error instanceof Error ? error.message : "Unable to load your design." });
      });

    return () => controller.abort();
  }, [id, router]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") {
    return (
      <Message title="Unable to open this design">
        {state.message} <Link href="/profile/designs" className="underline">Back to My Designs</Link>
      </Message>
    );
  }

  const { design } = state;
  return (
    <JerseyDesigner
      key={design.id}
      mode={{ kind: "new" }}
      initial={{ design: design.design, players: design.players }}
      savedDesign={{ id: design.id, name: design.name }}
    />
  );
}

// Ubah jersi yang sudah ada dalam troli.
// KOMPONEN: EditCartJersey - buka jersi custom yang ada dalam troli (dari localStorage) untuk diubah.
function EditCartJersey({ cartItemId }: { cartItemId: string }) {
  const item = useCartStore((state) =>
    state.items.find((cartItem) => cartItem.type === "CUSTOM_JERSEY" && cartItem.cartItemId === cartItemId)
  );

  if (!item || item.type !== "CUSTOM_JERSEY") {
    return (
      <Message title="This jersey is no longer in your cart">
        <Link href="/cart" className="underline">Back to cart</Link> or{" "}
        <Link href="/jersey-designer" className="underline">design a new jersey</Link>.
      </Message>
    );
  }

  const initial: DesignerInitial = { design: item.design, players: item.players };

  return <JerseyDesigner mode={{ kind: "cart", cartItemId }} initial={initial} />;
}

type OrderEditState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "locked"; orderId: number; reason: string }
  | { status: "ready"; mode: DesignerMode; initial: DesignerInitial };

// Ubah reka bentuk jersi dalam pesanan yang sudah dibuat.
/**
 * KOMPONEN: EditOrderJersey - buka jersi dalam pesanan untuk diubah.
 * Hanya jika pesanan PENDING/CONFIRMED dan belum direfund; selepas masuk pengeluaran, ia dikunci dengan penerangan.
 */
function EditOrderJersey({ orderId, itemId }: { orderId: number; itemId: number }) {
  const [state, setState] = useState<OrderEditState>({ status: "loading" });
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let token: string | null = null;
    try {
      token = localStorage.getItem("customerToken");
    } catch {}

    if (!token) {
      router.replace(`/login?redirect=${encodeURIComponent(`/jersey-designer?order=${orderId}&item=${itemId}`)}`);
      return;
    }

    getMyOrder(token, orderId)
      .then((result: { data: Order }) => {
        if (!active) return;
        const order = result.data;
        const item = order.items.find((orderItem) => orderItem.id === itemId);

        if (!item?.customDesign || !item.players?.length) {
          setState({ status: "error", message: "This custom jersey could not be found in your order." });
          return;
        }

        if (!isTemplateDesign(item.customDesign)) {
          setState({
            status: "locked",
            orderId,
            reason: "This jersey was designed with our oldest designer and can't be opened in the template editor.",
          });
          return;
        }

        const editable =
          (order.status === "PENDING" || order.status === "CONFIRMED") && order.paymentStatus !== "REFUNDED";
        if (!editable) {
          setState({
            status: "locked",
            orderId,
            reason:
              order.status === "PROCESSING" || order.status === "COMPLETED"
                ? "Your jerseys are already being produced, so the design can no longer be changed online."
                : "This order can no longer be edited.",
          });
          return;
        }

        const otherCustomQuantity = order.items
          .filter((orderItem) => orderItem.id !== itemId && orderItem.customDesign)
          .reduce((sum, orderItem) => sum + orderItem.quantity, 0);

        setState({
          status: "ready",
          mode: {
            kind: "order",
            orderId,
            itemId,
            orderNumber: order.orderNumber,
            lockedQuantity: order.paymentStatus === "PAID" ? item.quantity : null,
            otherCustomQuantity,
          },
          initial: {
            design: item.customDesign,
            players: item.players.map((player) => ({
              name: player.name,
              number: player.number,
              size: player.size as JerseySizeOption,
            })),
          },
        });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({ status: "error", message: error instanceof Error ? error.message : "Unable to load your order." });
        }
      });

    return () => {
      active = false;
    };
  }, [orderId, itemId, router]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") {
    return (
      <Message title="Unable to edit this jersey">
        {state.message} <Link href="/profile/orders" className="underline">Back to my orders</Link>
      </Message>
    );
  }
  if (state.status === "locked") {
    return (
      <Message title="This jersey can no longer be edited">
        {state.reason} Please contact the store if you need a change.{" "}
        <Link href={`/orders/${state.orderId}`} className="underline">Back to the order</Link>
      </Message>
    );
  }
  return <JerseyDesigner mode={state.mode} initial={state.initial} />;
}
