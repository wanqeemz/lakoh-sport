// GAMBAR ITEM PESANAN: guna gambar warna yang dibeli, bukan gambar utama produk.
import { isVideo } from "@/lib/media";
import type { OrderItem } from "@/lib/types/order";

/** The picture for an order line: the colour bought, else the product's main picture, else the custom design. */
export function orderItemImage(item: OrderItem): string | null {
  const bought = item.color ? item.product?.colors?.find((color) => color.name.toLowerCase() === item.color?.toLowerCase()) : undefined;
  return bought?.images.find((url) => !isVideo(url)) ?? item.product?.image ?? item.previewImageUrl ?? item.jerseyTemplate?.thumbnail ?? null;
}
