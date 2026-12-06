"use client";
// Kandungan JOB SHEET bagi jersi custom (pratonton dan kedudukan setiap logo/tulisan).

import { useEffect, useRef } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

import { useDesignAssets } from "@/components/jersey/template/design-images";
import { templatePiece, useJerseyTemplate, type JerseyTemplate } from "@/components/jersey/template/jersey-template";
import { migrateDesign } from "@/components/jersey/template/migrate-design";
import { letteringBox, renderTemplate, type Player } from "@/components/jersey/template/render-template";
import { assetUrl } from "@/lib/custom-jersey";
import {
  COLLAR_LABELS,
  SLEEVE_LABELS,
  designStyle,
  letteringStyle,
  pieceColor,
  pieceLabel,
  LETTERING_FONT_LABELS,
  type DesignLayer,
  type ImageLayer,
  type JerseyDesign,
  type LetteringLayer,
  type TemplateDesign,
} from "@/lib/jersey-design";

/**
 * Job sheet body for template designs: a picture of the whole pattern
 * sheet, part colours, every image with its size and position in cm, and the
 * name/number lettering. Sizes are for a size M jersey (1 unit ≈ 2 cm).
 */

const cmOf = (cmPerUnit: number) => (units: number) => `${(Math.abs(units) * cmPerUnit).toFixed(1).replace(/\.0$/, "")} cm`;

/** Where a layer sits on its part, measured as shown on the template. */
// Teks kedudukan logo (contoh: '5 cm dari kolar').
function positionText(template: JerseyTemplate, layer: DesignLayer) {
  const cm = cmOf(template.cmPerUnit);
  const piece = templatePiece(template, layer.piece);
  const across = layer.x - piece.center.x;
  const parts = [`centre ${cm(layer.y - piece.bbox.y0)} below the top of the ${pieceLabel(layer.piece, template.style).toLowerCase()}`];
  parts.push(Math.abs(across) < 0.25 ? "on the centre line" : `${cm(across)} ${across > 0 ? "right" : "left"} of centre`);
  if (layer.rotation) parts.push(`rotated ${Math.round(layer.rotation)}°`);
  return parts.join(", ");
}

// Gambar ringkas reka bentuk.
function TemplateSnapshot({ template, design, player }: { template: JerseyTemplate; design: JerseyDesign; player: Player }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { images, version } = useDesignAssets(design);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const width = 1400;
    const scale = width / template.width;
    canvas.width = width;
    canvas.height = Math.round(template.height * scale);
    renderTemplate(ctx, {
      template,
      design,
      images,
      player,
      transform: [scale, 0, 0, scale, 0, 0],
      mode: "editor",
      placeholders: false,
    });
  }, [template, design, images, version, player]);

  return <canvas ref={canvasRef} className="block h-auto w-full rounded-lg border" />;
}

// Badan job sheet.
export function JobSheetV2Body({ design: saved, player }: { design: TemplateDesign; player: Player }) {
  const state = useJerseyTemplate(designStyle(saved));
  if (state.status !== "ready") {
    return (
      <p className="my-6 flex items-center gap-2 text-neutral-500">
        {state.status === "error" ? state.error : <><Loader2 className="h-4 w-4 animate-spin" /> Loading template…</>}
      </p>
    );
  }
  const template = state.template;
  const cm = cmOf(template.cmPerUnit);
  // Older designs are shown on the current pattern of their style.
  const design = migrateDesign(saved, template).design;
  const images = design.layers.filter((layer): layer is ImageLayer => layer.kind === "image");
  const lettering = design.layers.filter((layer): layer is LetteringLayer => layer.kind !== "image");
  const style = design.style;

  return (
    <>
      <h2 className="mt-4 text-sm font-bold uppercase tracking-wide">Jersey style</h2>
      <p className="mt-1">
        Collar: <span className="font-semibold">{COLLAR_LABELS[style.collar]}</span> · Sleeves:{" "}
        <span className="font-semibold">{SLEEVE_LABELS[style.sleeves]}</span>
        {style.collar === "BUTTON" && <span className="text-neutral-600"> — 3 buttons in the collar colour.</span>}
        {style.sleeves === "SLEEVELESS" && <span className="text-neutral-600"> — sleeves cut at the shoulder; armholes bound in the collar colour.</span>}
      </p>

      <h2 className="mt-4 text-sm font-bold uppercase tracking-wide">Template (as printed, player: {player.name || "—"} #{player.number || "—"})</h2>
      <div className="mt-1.5">
        <TemplateSnapshot template={template} design={design} player={player} />
      </div>

      <h2 className="mt-4 text-sm font-bold uppercase tracking-wide">Part colours</h2>
      <div className="mt-1.5 grid grid-cols-4 gap-x-4 gap-y-1">
        {template.pieceKeys.map((piece) => (
          <p key={piece} className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 shrink-0 rounded border border-neutral-400" style={{ backgroundColor: pieceColor(design, piece) }} />
            <span className="truncate">{pieceLabel(piece, style)}</span>
            <span className="text-[11px] text-neutral-500">{pieceColor(design, piece)}</span>
          </p>
        ))}
      </div>

      <h2 className="mt-4 text-sm font-bold uppercase tracking-wide">Artwork ({images.length})</h2>
      {images.length === 0 ? (
        <p className="mt-1 text-neutral-500">No uploaded artwork — colours and lettering only.</p>
      ) : (
        <table className="mt-1.5 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-neutral-900 text-left text-[12px]">
              <th className="py-1.5 pr-2">Part</th>
              <th className="py-1.5 pr-2">File</th>
              <th className="py-1.5 pr-2">Print size</th>
              <th className="py-1.5">Position</th>
            </tr>
          </thead>
          <tbody>
            {images.map((layer) => {
              const widthInches = (layer.w * template.cmPerUnit) / 2.54;
              const dpi = layer.pixelWidth / Math.max(0.01, widthInches);
              return (
                <tr key={layer.id} className="border-b align-top">
                  <td className="py-1.5 pr-2 font-semibold">{pieceLabel(layer.piece, style)}</td>
                  <td className="py-1.5 pr-2">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={assetUrl(layer.fileUrl)!} alt="" className="h-10 w-10 shrink-0 rounded border bg-neutral-100 object-contain" />
                      <div className="min-w-0">
                        <p className="break-all">{layer.originalName}</p>
                        <p className="text-[11px] text-neutral-500">
                          {layer.pixelWidth} × {layer.pixelHeight} px · ~{Math.round(dpi)} dpi
                        </p>
                        {dpi < 100 && (
                          <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <AlertTriangle className="h-3 w-3" /> Low resolution for this size
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    {cm(layer.w)} × {cm(layer.h)}
                  </td>
                  <td className="py-1.5">{positionText(template, layer)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 className="mt-4 text-sm font-bold uppercase tracking-wide">Lettering</h2>
      <p className="mt-1 text-neutral-600">
        {lettering.length ? "UPPERCASE. Names and numbers print on top of all artwork." : "None — the customer chose jerseys without names and numbers."}
      </p>
      <table className="mt-1.5 w-full border-collapse">
        <tbody>
          {lettering.map((layer) => {
            const box = letteringBox(layer, design, { name: "PLAYER NAME", number: "88" });
            const { font, color, outline } = letteringStyle(design, layer.kind);
            return (
              <tr key={layer.id} className="border-b align-top">
                <td className="w-32 py-1.5 font-semibold">
                  {layer.kind === "name" ? "Player name" : layer.piece === "FRONT" ? "Front number" : "Back number"}
                </td>
                <td className="w-56 py-1.5 pr-2">
                  {LETTERING_FONT_LABELS[font]} ·{" "}
                  <span className="inline-block h-3 w-3 rounded border border-neutral-400 align-middle" style={{ backgroundColor: color }} /> {color}
                  {outline ? (
                    <>
                      {" "}· outline{" "}
                      <span className="inline-block h-3 w-3 rounded border border-neutral-400 align-middle" style={{ backgroundColor: outline }} /> {outline}
                    </>
                  ) : (
                    " · no outline"
                  )}
                </td>
                <td className="w-48 py-1.5 pr-2">
                  letters ~{cm(box.h)} high{layer.kind === "name" ? `, up to ~${cm(box.w)} wide` : ""}
                </td>
                <td className="py-1.5">{positionText(template, layer)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
