// Hari TUTUP padang/kedai (cuti umum, penyelenggaraan) dan fungsi tarikh waktu Malaysia.
import { Prisma, type Closure, type ClosureKind } from "../generated/prisma/client";

type Db = Pick<Prisma.TransactionClient, "closure">;

/** "YYYY-MM-DD" for a Malaysian calendar day; `offsetDays` moves it forward. */
// Tarikh hari ini (waktu Malaysia) dalam format YYYY-MM-DD.
export function malaysiaDateKey(offsetDays = 0, now = new Date()) {
  return new Date(now.getTime() + 8 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
}

/** A DATE column comes back as UTC midnight; this is its "YYYY-MM-DD". */
export const dateKeyOf = (value: Date) => value.toISOString().slice(0, 10);
/** "YYYY-MM-DD" as the value stored in a DATE column. */
export const dateValue = (key: string) => new Date(`${key}T00:00:00Z`);

/** Closures for this facility (or the whole company) overlapping from..to (inclusive keys). */
// Cari semua penutupan antara dua tarikh untuk satu padang atau seluruh syarikat.
export function closuresBetween(db: Db, from: string, to: string, facilityId?: number) {
  return db.closure.findMany({
    where: {
      startDate: { lte: dateValue(to) },
      endDate: { gte: dateValue(from) },
      ...(facilityId === undefined ? {} : { OR: [{ facilityId: null }, { facilityId }] }),
    },
    include: { facility: { select: { name: true } } },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });
}

// Semak sama ada padang ini ditutup pada tarikh tertentu.
/**
 * The closure that shuts this facility on `date`, if any. A company-wide holiday
 * or closure wins over a pitch's own maintenance, as it is what customers expect to see.
 */
export async function closureOn(db: Db, facilityId: number, date: string) {
  const found = await closuresBetween(db, date, date, facilityId);
  return found.find((closure) => closure.facilityId === null) ?? found[0] ?? null;
}

export type DayStatus = "AVAILABLE" | "FULLY_BOOKED" | "CLOSED" | "MAINTENANCE";

export const statusOfClosure = (kind: ClosureKind): DayStatus => (kind === "MAINTENANCE" ? "MAINTENANCE" : "CLOSED");

export const closureJson = (closure: Closure & { facility?: { name: string } | null }) => ({
  id: closure.id,
  title: closure.title,
  kind: closure.kind,
  facilityId: closure.facilityId,
  facilityName: closure.facility?.name ?? null,
  startDate: dateKeyOf(closure.startDate),
  endDate: dateKeyOf(closure.endDate),
  note: closure.note,
});

/** Thrown when someone tries to book a closed day; carries what to tell them. */
// Ralat khas apabila pelanggan cuba menempah pada hari tutup.
export class ClosedDayError extends Error {
  constructor(public closure: Closure) {
    super("CLOSED_DAY");
  }
}
