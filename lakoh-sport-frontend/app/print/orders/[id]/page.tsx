"use client";
// JOB SHEET (untuk dicetak): butiran jersi setiap pesanan untuk kilang pengeluaran.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Loader2, Printer } from "lucide-react";

import { AdminGuard } from "@/components/auth/admin-guard";
import { getAdminOrder, type AdminOrder, type AdminOrderItem } from "@/lib/api/admin-orders";
import { JERSEY_SIZES, assetUrl, autoTextColor, summarizeSizes } from "@/lib/custom-jersey";
import { CM_PER_UNIT, REFERENCE_SIZE, nameNumberSpec, printPlacements } from "@/lib/jersey-print-spec";
import { JobSheetV2Body } from "@/components/orders/job-sheet-v2";
import { DeliveryDetails } from "@/components/orders/delivery-details";
import { isTemplateDesign, printsNames } from "@/lib/jersey-design";
import { TEAM_ARTWORK_INFO, teamArtworkOf, teamSizeSummary } from "@/lib/team-order";
import { sizeName } from "@/lib/api/products";

/**
 * Printable production job sheet for an order (A4, one page per custom jersey
 * and one per team order: artwork with its place, and the player list).
 * Opened from the admin order page: /print/orders/:id
 */
export default function JobSheetPage() {
  return (
    <AdminGuard>
      <JobSheet />
    </AdminGuard>
  );
}

const dateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" }) : "—";

// Muat pesanan dan susun halaman job sheet.
function JobSheet() {
  const params = useParams<{ id: string }>();
  const orderId = Number(params.id);
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [error, setError] = useState("");
  const [printedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("adminToken");
    if (!token || !Number.isSafeInteger(orderId) || orderId <= 0) return;

    getAdminOrder(token, orderId)
      .then((result) => {
        if (active) setOrder(result.data);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load order.");
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  if (error) return <p className="p-10 text-center text-destructive">{error}</p>;
  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const customItems = order.items.filter((item) => item.customDesign && item.players?.length);
  // Team orders are stored one line per size: put each team's lines together.
  const teamLines = order.items.filter((item) => !item.customDesign && item.productId && item.players?.length);
  const teams = [...teamLines.reduce((groups, item) => {
    const key = JSON.stringify([item.productId, item.color ?? "", item.itemNotes ?? "", teamArtworkOf(item).map((art) => [art.placement, art.url, art.note ?? ""])]);
    groups.set(key, [...(groups.get(key) ?? []), item]);
    return groups;
  }, new Map<string, AdminOrderItem[]>()).values()];
  const otherItems = order.items.filter((item) => !(item.players?.length && (item.customDesign || item.productId)));

  return (
    <div className="mx-auto w-full max-w-[210mm] bg-white px-6 py-6 text-[13px] text-neutral-900 print:max-w-none print:p-0">
      {/* A4 pages with a small margin; keep colours (swatches, previews) when printing. */}
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print { html, body { background: #fff; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      `}</style>

      <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
        <p className="text-sm text-neutral-500">
          {customItems.length} custom jersey design{customItems.length === 1 ? "" : "s"}
          {teams.length > 0 && ` · ${teams.length} team order${teams.length === 1 ? "" : "s"}`} · one page each
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
        >
          <Printer className="h-4 w-4" /> Print job sheet
        </button>
      </div>

      {customItems.length === 0 && teams.length === 0 && (
        <p className="rounded-lg border p-6 text-center text-neutral-500">This order has no custom jerseys or team orders to produce.</p>
      )}

      {customItems.map((item, index) => (
        <JerseyPage
          key={item.id}
          order={order}
          item={item}
          index={index}
          count={customItems.length}
          printedAt={printedAt}
        />
      ))}

      {teams.map((lines, index) => (
        <TeamOrderPage key={lines[0]!.id} order={order} lines={lines} index={index} count={teams.length} printedAt={printedAt} first={index === 0 && customItems.length === 0} />
      ))}

      {otherItems.length > 0 && (
        <section className="mt-8 break-before-page">
          <h2 className="text-base font-bold">Other items in order {order.orderNumber}</h2>
          <table className="mt-3 w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-neutral-900 text-left">
                <th className="py-1.5">Item</th>
                <th className="py-1.5">Size</th>
                <th className="py-1.5 text-right">Qty</th>
                <th className="w-20 py-1.5 text-center">Packed</th>
              </tr>
            </thead>
            <tbody>
              {otherItems.map((item) => (
                <tr key={item.id} className="border-b">
                  <td className="py-1.5">{item.itemName ?? item.product?.name ?? "Item"}</td>
                  <td className="py-1.5">{item.color ? `${item.color} · ${item.size}` : item.size}</td>
                  <td className="py-1.5 text-right">{item.quantity}</td>
                  <td className="py-1.5 text-center">☐</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

/** One A4 page for a team order: shirt, colour and sizes, artwork with its place, players. */
// Halaman job sheet untuk pesanan pasukan.
function TeamOrderPage({ order, lines, index, count, printedAt, first }: { order: AdminOrder; lines: AdminOrderItem[]; index: number; count: number; printedAt: string; first: boolean }) {
  const item = lines[0]!;
  const players = lines.flatMap((line) => line.players ?? []);
  const artwork = teamArtworkOf(item);
  return (
    <section className={first ? "" : "break-before-page"}>
      <header className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Production job sheet · Team order</p>
          <h1 className="text-xl font-bold">{order.orderNumber}</h1>
          <p className="text-neutral-600">
            Team order {index + 1} of {count} · {players.length} pcs · {teamSizeSummary(players)}
          </p>
        </div>
        <div className="text-right text-[11px] text-neutral-500">
          <p>Customer: {order.customer?.name ?? "—"}</p>
          <p>Printed: {dateTime(printedAt)}</p>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded border p-2">
          <p className="text-[11px] uppercase text-neutral-500">Jersey</p>
          <p className="font-semibold">{item.itemName ?? item.product?.name ?? "Shop jersey"}</p>
        </div>
        <div className="rounded border p-2">
          <p className="text-[11px] uppercase text-neutral-500">Color</p>
          <p className="font-semibold">{item.color ?? "—"}</p>
        </div>
        <div className="rounded border p-2">
          <p className="text-[11px] uppercase text-neutral-500">Sizes</p>
          <p className="font-semibold">{teamSizeSummary(players)}</p>
        </div>
      </div>

      <h2 className="mt-5 text-sm font-bold uppercase">Artwork</h2>
      {artwork.length ? (
        <div className="mt-2 grid grid-cols-3 gap-3">
          {artwork.map((art, at) => (
            <figure key={`${art.placement}-${at}`} className="rounded border p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetUrl(art.url) ?? ""} alt={art.name} className="h-28 w-full object-contain" />
              <figcaption className="mt-1.5 text-[11px]">
                <span className="font-semibold">{TEAM_ARTWORK_INFO[art.placement]?.label ?? art.placement}</span>
                <span className="block truncate text-neutral-500">{art.name}</span>
                {art.note && <span className="block italic">“{art.note}”</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-neutral-500">No artwork: names and numbers only.</p>
      )}

      {item.itemNotes && (
        <p className="mt-4 rounded border border-amber-400 bg-amber-50 p-2">
          <span className="font-semibold">Customer notes: </span>
          {item.itemNotes}
        </p>
      )}

      <h2 className="mt-5 text-sm font-bold uppercase">Players ({players.length})</h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-neutral-900 text-left">
            <th className="w-8 py-1">#</th>
            <th className="py-1">Name</th>
            <th className="py-1">Number</th>
            <th className="py-1">Size</th>
            <th className="w-16 py-1 text-center">Printed</th>
            <th className="w-16 py-1 text-center">Packed</th>
          </tr>
        </thead>
        <tbody>
          {players.map((player, row) => (
            <tr key={`${player.id ?? row}`} className="border-b">
              <td className="py-1 text-neutral-500">{row + 1}</td>
              <td className="py-1 font-semibold uppercase">{player.name || "—"}</td>
              <td className="py-1 font-semibold">{player.number || "—"}</td>
              <td className="py-1">{sizeName(player.size)}</td>
              <td className="py-1 text-center">☐</td>
              <td className="py-1 text-center">☐</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// Halaman job sheet untuk satu jersi custom.
function JerseyPage({
  order,
  item,
  index,
  count,
  printedAt,
}: {
  order: AdminOrder;
  item: AdminOrderItem;
  index: number;
  count: number;
  printedAt: string;
}) {
  const design = item.customDesign!;
  const players = [...(item.players ?? [])].sort(
    (a, b) =>
      JERSEY_SIZES.indexOf(a.size as (typeof JERSEY_SIZES)[number]) -
        JERSEY_SIZES.indexOf(b.size as (typeof JERSEY_SIZES)[number]) ||
      (Number(a.number) || 999) - (Number(b.number) || 999) ||
      a.name.localeCompare(b.name)
  );
  // v2 = template designer; v1 = older fixed-zone designer (kept for old orders).
  const v1 = isTemplateDesign(design) ? null : design;
  const placements = v1 ? printPlacements(v1.placements) : [];
  const text = nameNumberSpec();
  const textColor = v1 ? v1.textColor ?? autoTextColor(v1.baseColor) : "";
  const preview = assetUrl(item.previewImageUrl);
  const version = item.designVersion ?? 1;

  return (
    <section className={index > 0 ? "break-before-page pt-2" : ""}>
      {/* Header */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-500">Lakoh Sport · Production job sheet</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">{order.orderNumber}</h1>
          <p className="mt-0.5 text-neutral-600">
            Custom jersey {index + 1} of {count} · {item.quantity} pcs · {summarizeSizes(players.map((p) => p.size))}
          </p>
        </div>
        <div className="text-right text-[12px] leading-5">
          <p>
            <span className="text-neutral-500">Customer:</span> {order.customer.name}
          </p>
          {order.customer.phone && (
            <p>
              <span className="text-neutral-500">Phone:</span> {order.customer.phone}
            </p>
          )}
          <p>
            <span className="text-neutral-500">Ordered:</span> {dateTime(order.createdAt)}
          </p>
          <p>
            <span className="text-neutral-500">Status:</span> {order.status} · {order.paymentStatus}
          </p>
          <p className={version > 1 ? "font-bold" : ""}>
            <span className="font-normal text-neutral-500">Design version:</span> {version}
            {version > 1 && ` (updated ${dateTime(item.designUpdatedAt)})`}
          </p>
        </div>
      </header>

      <div className="mt-3 rounded-lg border border-neutral-900 p-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-500">Deliver to</p>
        <DeliveryDetails order={order} fallback={{ name: order.customer.name, phone: order.customer.phone }} compact className="text-[12px]" />
      </div>

      {item.fabricName && (
        <p className="mt-3 rounded-lg border-2 border-neutral-900 p-2.5 text-[15px]">
          <span className="text-[12px] font-bold uppercase tracking-wide">Fabric: </span>
          <span className="font-black uppercase">{item.fabricName}</span>
        </p>
      )}

      {isTemplateDesign(design) && (
        <>
          {design.notes?.trim() && (
            <div className="mt-3 rounded-lg border-2 border-neutral-900 p-2.5">
              <p className="text-[12px] font-bold uppercase tracking-wide">Customer notes</p>
              <p className="mt-0.5 whitespace-pre-line break-words">{design.notes.trim()}</p>
            </div>
          )}
          {!printsNames(design) && (
            <p className="mt-3 rounded-lg border-2 border-neutral-900 p-2.5 font-bold">
              WITHOUT NAME &amp; NUMBER — plain jerseys, do not print lettering.
            </p>
          )}
          {preview && (
            <div className="mt-4 flex items-center justify-center rounded-lg border bg-neutral-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Jersey preview, front and back" className="max-h-[200px] w-full object-contain" />
            </div>
          )}
          <JobSheetV2Body design={design} player={{ name: players[0]?.name ?? "", number: players[0]?.number ?? "" }} />
        </>
      )}

      {v1 && (
        <>
      {/* Preview + colours */}
      <div className="mt-4 grid grid-cols-[1fr_200px] gap-5">
        <div className="flex items-center justify-center rounded-lg border bg-neutral-50 p-2">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Jersey preview, front and back" className="max-h-[230px] w-full object-contain" />
          ) : (
            <p className="py-10 text-neutral-400">No preview</p>
          )}
        </div>
        <div className="space-y-3">
          <ColorRow label="Jersey colour" hex={v1.baseColor} />
          <ColorRow label="Name & number" hex={textColor} note={v1.textColor ? undefined : "auto"} />
          <div>
            <p className="text-[11px] uppercase tracking-wide text-neutral-500">Collar, cuffs, hem</p>
            <p className="font-medium">Jersey colour (no print)</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-neutral-500">Lettering font</p>
            <p className="font-medium">{text.font}</p>
          </div>
        </div>
      </div>

      {/* Artwork */}
      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">Artwork ({placements.length})</h2>
      {placements.length === 0 ? (
        <p className="mt-1 text-neutral-500">No uploaded artwork — plain jersey with name and number only.</p>
      ) : (
        <table className="mt-1.5 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-neutral-900 text-left text-[12px]">
              <th className="py-1.5 pr-2">Place</th>
              <th className="py-1.5 pr-2">File</th>
              <th className="py-1.5 pr-2">Print size</th>
              <th className="py-1.5">Position</th>
            </tr>
          </thead>
          <tbody>
            {placements.map((placement) => (
              <tr key={placement.zone} className="border-b align-top">
                <td className="py-1.5 pr-2 font-semibold">{placement.label}</td>
                <td className="py-1.5 pr-2">
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={assetUrl(placement.fileUrl)!} alt="" className="h-10 w-10 shrink-0 rounded border bg-neutral-100 object-contain" />
                    <div className="min-w-0">
                      <p className="break-all">{placement.originalName}</p>
                      <p className="text-[11px] text-neutral-500">{placement.pixels}</p>
                      {placement.lowResolution && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <AlertTriangle className="h-3 w-3" /> Low resolution for this size
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-1.5 pr-2">{placement.printSize}</td>
                <td className="py-1.5">{placement.position}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Name & number */}
      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">Back lettering</h2>
      <table className="mt-1.5 w-full border-collapse">
        <tbody>
          <tr className="border-b">
            <td className="w-28 py-1.5 font-semibold">Player name</td>
            <td className="py-1.5 pr-2">{text.name.size}</td>
            <td className="py-1.5">{text.name.position}</td>
          </tr>
          <tr className="border-b">
            <td className="py-1.5 font-semibold">Number</td>
            <td className="py-1.5 pr-2">{text.number.size}</td>
            <td className="py-1.5">{text.number.position}</td>
          </tr>
        </tbody>
      </table>

        </>
      )}

      {/* Players */}
      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">
        Players ({players.length}) · {summarizeSizes(players.map((p) => p.size))}
      </h2>
      <table className="mt-1.5 w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-neutral-900 text-left text-[12px]">
            <th className="w-8 py-1.5">#</th>
            <th className="w-14 py-1.5">Size</th>
            <th className="w-16 py-1.5">No.</th>
            <th className="py-1.5">Name</th>
            <th className="w-16 py-1.5 text-center">Printed</th>
            <th className="w-16 py-1.5 text-center">Checked</th>
          </tr>
        </thead>
        <tbody>
          {players.map((player, row) => (
            <tr key={player.id} className="border-b">
              <td className="py-1 text-neutral-500">{row + 1}</td>
              <td className="py-1 font-semibold">{player.size}</td>
              <td className="py-1 font-semibold">{player.number || "—"}</td>
              <td className="py-1">{player.name || "— (no name)"}</td>
              <td className="py-1 text-center">☐</td>
              <td className="py-1 text-center">☐</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="mt-4 border-t pt-2 text-[11px] leading-4 text-neutral-500">
        Sizes and positions are estimates for a size {REFERENCE_SIZE} jersey (1 model unit ≈ {CM_PER_UNIT} cm);
        scale for other sizes and check against the preview. Use the original files from the admin order page.
        Printed {dateTime(printedAt)}.
      </footer>
    </section>
  );
}

function ColorRow({ label, hex, note }: { label: string; hex: string; note?: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="flex items-center gap-2 font-medium">
        <span className="inline-block h-5 w-5 rounded border border-neutral-400" style={{ backgroundColor: hex }} />
        {hex.toUpperCase()}
        {note && <span className="text-[11px] font-normal text-neutral-500">({note})</span>}
      </p>
    </div>
  );
}
