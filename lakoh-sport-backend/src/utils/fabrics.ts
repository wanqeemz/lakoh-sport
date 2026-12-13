// JENIS KAIN untuk jersi custom. Harga jersi = harga ikut kuantiti + caj tambahan kain.
import { Prisma, type JerseyFabric } from "../generated/prisma/client";

/**
 * Custom jersey fabrics. The price of a custom jersey is the bulk tier price
 * plus the surcharge of its fabric. Orders keep a copy of the fabric's name and
 * surcharge, so editing the fabric list never changes an existing order.
 */

type Db = Prisma.TransactionClient | { jerseyFabric: Prisma.TransactionClient["jerseyFabric"] };

export type FabricChoice = { code: string; name: string; surcharge: Prisma.Decimal };

// Format data kain yang dihantar ke frontend.
export function fabricJson(fabric: JerseyFabric) {
  return {
    id: fabric.id,
    code: fabric.code,
    name: fabric.name,
    description: fabric.description,
    surcharge: Number(fabric.surcharge),
    isActive: fabric.isActive,
    sortOrder: fabric.sortOrder,
  };
}

// Senarai kain yang masih ditawarkan.
export function activeFabrics(db: Db) {
  return db.jerseyFabric.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
}

// Tentukan kain bagi jersi custom (kain pilihan pelanggan atau kain pertama).
/**
 * The fabric for a new or edited custom jersey: the chosen one (must be on
 * offer), or the first fabric when none was chosen. Null when the shop has no
 * fabrics set up. Throws INVALID_FABRIC for an unknown or withdrawn fabric.
 */
export async function resolveFabric(db: Db, code: string | undefined): Promise<FabricChoice | null> {
  const fabrics = await activeFabrics(db);
  const fabric = code ? fabrics.find((item) => item.code === code) : fabrics[0];
  if (code && !fabric) throw new Error("INVALID_FABRIC");
  return fabric ? { code: fabric.code, name: fabric.name, surcharge: fabric.surcharge } : null;
}

// Kira harga seunit: harga asas + caj kain.
/** Unit price of a custom jersey: bulk tier price + fabric surcharge. */
export function withSurcharge(tierPrice: Prisma.Decimal, surcharge: Prisma.Decimal | null | undefined) {
  return tierPrice.plus(surcharge ?? 0);
}
