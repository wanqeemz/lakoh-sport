// KOS PENGHANTARAN: harga kilogram pertama + harga setiap kilogram tambahan, ikut zon
// (Semenanjung atau Sabah/Sarawak/Labuan).
import { Prisma, type ProductCategory, type ShippingSettings } from "../generated/prisma/client";

/**
 * Delivery charge, worked out like a courier rate card: a price for the first
 * kilogram and a price for every extra (started) kilogram, by zone.
 * The frontend has the same formula (lib/shipping.ts) to show the fee at checkout;
 * the server's figure is the one that is charged.
 */

// ShippingZone: dua zon penghantaran. WEST = Semenanjung Malaysia, EAST = Sabah, Sarawak dan Labuan.
export type ShippingZone = "WEST" | "EAST";

// ZONE_LABELS: nama zon yang dipaparkan kepada pelanggan dan Office.
export const ZONE_LABELS: Record<ShippingZone, string> = {
  WEST: "Peninsular Malaysia",
  EAST: "Sabah, Sarawak & Labuan",
};

/** Sabah, Sarawak and Labuan are East Malaysia; everything else is Peninsular. */
// Tentukan zon berdasarkan negeri.
/**
 * FUNGSI: zoneOf
 * APA: Tentukan zon daripada nama negeri yang dipilih pelanggan di checkout.
 * INPUT: state, contoh "Kelantan" atau "Sabah".
 * OUTPUT: "EAST" jika nama negeri mengandungi sabah, sarawak atau labuan (tidak kira huruf besar/kecil); jika tidak, "WEST".
 */
export function zoneOf(state: string): ShippingZone {
  return /sabah|sarawak|labuan/i.test(state) ? "EAST" : "WEST";
}

// Baca tetapan penghantaran yang ditetapkan oleh Office.
/**
 * FUNGSI: getShippingSettings
 * APA: Ambil tetapan penghantaran yang Admin tetapkan di Office > Settings > Store & delivery
 *   (harga kg pertama, harga kg tambahan, berat setiap jenis barang, penghantaran percuma).
 * CARA: upsert pada baris id 1. Jika baris belum wujud (sistem baru), ia dicipta dengan nilai lalai,
 *   jadi fungsi ini sentiasa memulangkan tetapan yang sah.
 */
export async function getShippingSettings(tx: Prisma.TransactionClient): Promise<ShippingSettings> {
  return tx.shippingSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

// Anggaran berat (gram) satu item mengikut kategori produk.
/**
 * FUNGSI: categoryGrams
 * APA: Berat anggaran (gram) SATU barang mengikut kategorinya: seluar, stokin, aksesori, atau jersi (lalai).
 * INPUT: settings (tetapan berat daripada Office) dan category produk.
 * OUTPUT: gram, contoh jersi 250 g.
 */
export function categoryGrams(settings: ShippingSettings, category: ProductCategory): number {
  switch (category) {
    case "PANTS":
      return settings.pantsGrams;
    case "SOCKS":
      return settings.socksGrams;
    case "ACCESSORY":
      return settings.accessoryGrams;
    default:
      return settings.jerseyGrams;
  }
}

/** Parcel weight in grams: the items plus packaging. */
// Berat bungkusan = berat item + pembungkusan.
/**
 * FUNGSI: parcelGrams
 * APA: Berat bungkusan = jumlah berat barang + berat pembungkusan (kotak/plastik).
 * OUTPUT: 0 jika tiada barang (contoh pesanan kosong), supaya tiada caj penghantaran.
 */
export function parcelGrams(settings: ShippingSettings, itemGrams: number): number {
  return itemGrams > 0 ? itemGrams + settings.packagingGrams : 0;
}

// Kira kos penghantaran akhir untuk satu pesanan.
/**
 * FUNGSI: shippingQuote
 * APA: Kira kos penghantaran akhir untuk satu pesanan, seperti kad harga kurier.
 * INPUT:
 *   - settings: tetapan penghantaran.
 *   - input.state: negeri penghantaran (untuk tentukan zon).
 *   - input.grams: berat bungkusan.
 *   - input.subtotal: jumlah harga barang (untuk semakan penghantaran percuma).
 * OUTPUT: { zone, grams, fee (RM), free (true jika percuma) }.
 * LANGKAH:
 *   1. Jika Office tetapkan "percuma bila belanja >= RMx" dan pelanggan mencapainya -> RM0.
 *   2. Berat 0 -> RM0.
 *   3. Tukar gram ke kilogram dan bundarkan KE ATAS (1,200 g = 2 kg), seperti kurier sebenar.
 *   4. Kos = harga kg pertama + harga kg tambahan x (kg - 1), ikut zon.
 * CONTOH: Semenanjung, RM8 kg pertama, RM3 kg tambahan, 1.2 kg -> RM8 + RM3 x 1 = RM11.
 * NOTA: frontend menunjukkan anggaran yang sama, tetapi angka dari server ini yang sebenarnya dicaj.
 */
export function shippingQuote(
  settings: ShippingSettings,
  input: { state: string; grams: number; subtotal: Prisma.Decimal }
): { zone: ShippingZone; grams: number; fee: Prisma.Decimal; free: boolean } {
  const zone = zoneOf(input.state);
  const grams = Math.max(0, Math.round(input.grams));
  if (settings.freeShippingMin !== null && input.subtotal.gte(settings.freeShippingMin)) {
    return { zone, grams, fee: new Prisma.Decimal(0), free: true };
  }
  if (grams === 0) return { zone, grams, fee: new Prisma.Decimal(0), free: false };
  const kilos = Math.ceil(grams / 1000);
  const first = zone === "EAST" ? settings.eastFirstKg : settings.westFirstKg;
  const extra = zone === "EAST" ? settings.eastExtraKg : settings.westExtraKg;
  return { zone, grams, fee: first.plus(extra.mul(kilos - 1)), free: false };
}
