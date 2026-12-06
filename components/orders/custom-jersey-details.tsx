// BUTIRAN JERSI CUSTOM dalam pesanan: pratonton, warna, logo, tulisan, pemain dan fail.
import { Download, MessageSquareText } from "lucide-react";

import { assetUrl, autoTextColor, ZONE_INFO, type CustomJerseyZone } from "@/lib/custom-jersey";
import type { OrderItem } from "@/lib/types/order";
import {
  CM_PER_UNIT,
  designStyle,
  letteringStyle,
  pieceColor,
  pieceLabel,
  printsNames,
  styleLabel,
  stylePieces,
  LETTERING_FONT_LABELS,
  PIECE_LABELS,
  isTemplateDesign,
  type ImageLayer,
  type TemplateDesign,
} from "@/lib/jersey-design";

type CustomJerseyFields = Pick<
  OrderItem,
  "previewImageUrl" | "customDesign" | "players" | "designVersion" | "designUpdatedAt" | "fabricName" | "fabricSurcharge"
> & { productId?: number | null };

/** True for jerseys designed by the customer (not old admin templates, not team orders of shop jerseys). */
export function isCustomDesignItem(item: CustomJerseyFields) {
  return Boolean(item.previewImageUrl || item.customDesign || (item.players?.length && !item.productId));
}

/**
 * Preview, colour, uploaded images and player list of a customer-designed jersey.
 * `showFiles` adds download links to the original uploads (for the admin / printer).
 */
// Komponen butiran jersi custom.
export function CustomJerseyDetails({ item, showFiles = false }: { item: CustomJerseyFields; showFiles?: boolean }) {
  const preview = assetUrl(item.previewImageUrl);
  const design = item.customDesign;
  const players = item.players ?? [];
  const withNames = !design || !isTemplateDesign(design) || printsNames(design);
  const notes = design && isTemplateDesign(design) ? design.notes?.trim() : "";

  const surcharge = Number(item.fabricSurcharge ?? 0);

  return (
    <div className="mt-3 space-y-4">
      {item.fabricName && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Fabric:</span>
          <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-brand">{item.fabricName}</span>
          {surcharge > 0 && <span className="text-xs text-muted-foreground">+RM {surcharge.toFixed(2)} per jersey</span>}
        </p>
      )}
      {notes && (
        <div className="rounded-lg border border-brand-strong/40 bg-brand/10 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold">
            <MessageSquareText className="size-4" /> Customer&apos;s jersey notes
          </p>
          <p className="mt-1 whitespace-pre-line break-words leading-6">{notes}</p>
        </div>
      )}
      {(item.designVersion ?? 1) > 1 && (
        <p className="inline-flex rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-400">
          Design updated by customer (version {item.designVersion}
          {item.designUpdatedAt
            ? `, ${new Date(item.designUpdatedAt).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" })}`
            : ""}
          ) — print this version
        </p>
      )}

      {preview && (
        <a href={preview} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Jersey preview (front and back)" className="w-full max-w-md rounded-lg border bg-muted object-contain" />
        </a>
      )}

      {design && isTemplateDesign(design) && <DesignSummary design={design} showFiles={showFiles} />}

      {design && !isTemplateDesign(design) && (
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2">
            <span className="text-muted-foreground">Jersey colour:</span>
            <span className="inline-block h-4 w-4 rounded-full border" style={{ backgroundColor: design.baseColor }} />
            <span>{design.baseColor}</span>
          </p>
          <p className="flex items-center gap-2">
            <span className="text-muted-foreground">Name & number colour:</span>
            <span
              className="inline-block h-4 w-4 rounded-full border"
              style={{ backgroundColor: design.textColor ?? autoTextColor(design.baseColor) }}
            />
            <span>{design.textColor ?? `Auto (${autoTextColor(design.baseColor)})`}</span>
          </p>

          {design.placements.length > 0 ? (
            <div>
              <p className="text-muted-foreground">Images:</p>
              <ul className="mt-1 space-y-1">
                {design.placements.map((placement) => {
                  const url = assetUrl(placement.fileUrl);
                  const zoneLabel = ZONE_INFO[placement.zone as CustomJerseyZone]?.label ?? placement.zone;
                  return (
                    <li key={placement.zone} className="flex items-center gap-2">
                      {url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="" className="h-8 w-8 rounded border bg-muted object-contain" />
                      )}
                      <span className="font-medium">{zoneLabel}</span>
                      <span className="truncate text-muted-foreground">
                        {placement.originalName} ({placement.width}×{placement.height}px)
                      </span>
                      {showFiles && url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          download={placement.originalName}
                          className="ml-auto inline-flex shrink-0 items-center gap-1 text-primary hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="text-muted-foreground">No images uploaded (plain jersey).</p>
          )}
        </div>
      )}

      {players.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[280px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1 pr-2 font-medium">#</th>
                {withNames && (
                  <>
                    <th className="py-1 pr-2 font-medium">Name</th>
                    <th className="py-1 pr-2 font-medium">Number</th>
                  </>
                )}
                <th className="py-1 font-medium">Size</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player, index) => (
                <tr key={player.id} className="border-b last:border-0">
                  <td className="py-1 pr-2 text-muted-foreground">{index + 1}</td>
                  {withNames && (
                    <>
                      <td className="py-1 pr-2">{player.name || "—"}</td>
                      <td className="py-1 pr-2">{player.number || "—"}</td>
                    </>
                  )}
                  <td className="py-1">{player.size}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Template design: part colours, images per part, lettering style. */
// Ringkasan reka bentuk (gaya, kain, lapisan).
function DesignSummary({ design, showFiles }: { design: TemplateDesign; showFiles: boolean }) {
  const images = design.layers.filter((layer): layer is ImageLayer => layer.kind === "image");
  const frontNumber = design.layers.some((layer) => layer.kind === "number" && layer.piece === "FRONT");
  const style = designStyle(design);

  return (
    <div className="space-y-3 text-sm">
      <p>
        <span className="text-muted-foreground">Style:</span> <span className="font-medium">{styleLabel(style)}</span>
      </p>
      <div>
        <p className="text-muted-foreground">Colours:</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {stylePieces(style).map((piece) => (
            <span key={piece} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs">
              <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: pieceColor(design, piece) }} />
              {pieceLabel(piece, style)} {pieceColor(design, piece)}
            </span>
          ))}
        </div>
      </div>

      {!printsNames(design) && (
        <p>
          <span className="text-muted-foreground">Name &amp; number:</span> <span className="font-medium">Without (plain jerseys)</span>
        </p>
      )}
      {printsNames(design) && (["name", "number"] as const).map((kind) => {
        const { font, color, outline } = letteringStyle(design, kind);
        return (
          <p key={kind} className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{kind === "name" ? "Name:" : "Number:"}</span>
            <span>{LETTERING_FONT_LABELS[font]} font</span>
            <span className="inline-block h-4 w-4 rounded-full border" style={{ backgroundColor: color }} />
            <span>{color}</span>
            {outline && (
              <>
                <span className="text-muted-foreground">outline</span>
                <span className="inline-block h-4 w-4 rounded-full border" style={{ backgroundColor: outline }} />
                <span>{outline}</span>
              </>
            )}
            {kind === "number" && frontNumber && <span className="text-muted-foreground">· on the front too</span>}
          </p>
        );
      })}

      {images.length > 0 ? (
        <div>
          <p className="text-muted-foreground">Images ({images.length}):</p>
          <ul className="mt-1 space-y-1">
            {images.map((layer) => {
              const url = assetUrl(layer.fileUrl);
              return (
                <li key={layer.id} className="flex items-center gap-2">
                  {url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" className="h-8 w-8 rounded border bg-muted object-contain" />
                  )}
                  <span className="font-medium">{PIECE_LABELS[layer.piece]}</span>
                  <span className="truncate text-muted-foreground">
                    {layer.originalName} · ~{(layer.w * CM_PER_UNIT).toFixed(0)} × {(layer.h * CM_PER_UNIT).toFixed(0)} cm
                    {layer.rotation ? ` · ${Math.round(layer.rotation)}°` : ""}
                  </span>
                  {showFiles && url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      download={layer.originalName}
                      className="ml-auto inline-flex shrink-0 items-center gap-1 text-primary hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-muted-foreground">No images uploaded (colours and lettering only).</p>
      )}
    </div>
  );
}
