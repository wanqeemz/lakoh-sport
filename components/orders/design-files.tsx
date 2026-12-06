"use client";
// FAIL REKA BENTUK untuk Office: muat turun mockup dan fail cetakan (ZIP) bagi kilang.

import { useEffect, useMemo, useState } from "react";
import { Download, FileArchive, Loader2 } from "lucide-react";

import { useDesignAssets } from "@/components/jersey/template/design-images";
import { useJerseyTemplate, type JerseyTemplate } from "@/components/jersey/template/jersey-template";
import { migrateDesign } from "@/components/jersey/template/migrate-design";
import { Button } from "@/components/ui/button";
import { designStyle, isTemplateDesign, type JerseyDesign, type TemplateDesign } from "@/lib/jersey-design";
import { buildPrintZip, PRINT_DPI_OPTIONS, renderMockup, type PrintDpi } from "@/lib/print-files";
import { PRINT_FORMAT_LABELS, PRINT_FORMATS, type PrintFormat } from "@/lib/print-formats";
import { downloadBlob } from "@/lib/zip";

type DesignItem = {
  id: number;
  customDesign?: unknown;
  players?: { name: string; number: string; size: string }[];
  itemName?: string | null;
  fabricName?: string | null;
  quantity: number;
};

const fileName = (value: string) => value.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-|-$/g, "");

/**
 * "Design mockup (2D)" for a custom jersey on an order, with a PNG download.
 * In the office (`production`), also the production print files as a ZIP.
 */
// Komponen utama fail reka bentuk.
export function DesignFiles({ item, orderNumber, production = false }: { item: DesignItem; orderNumber: string; production?: boolean }) {
  const saved = isTemplateDesign(item.customDesign) ? (item.customDesign as TemplateDesign) : null;
  if (!saved) return null;
  return <DesignFilesInner saved={saved} item={item} orderNumber={orderNumber} production={production} />;
}

function DesignFilesInner({ saved, item, orderNumber, production }: { saved: TemplateDesign; item: DesignItem; orderNumber: string; production: boolean }) {
  const state = useJerseyTemplate(designStyle(saved));
  if (state.status !== "ready") {
    return (
      <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        {state.status === "error" ? state.error : <><Loader2 className="size-4 animate-spin" /> Loading the 2D mockup…</>}
      </p>
    );
  }
  return <Ready template={state.template} saved={saved} item={item} orderNumber={orderNumber} production={production} />;
}

// Paparan selepas templat jersi dimuat.
function Ready({ template, saved, item, orderNumber, production }: { template: JerseyTemplate; saved: TemplateDesign; item: DesignItem; orderNumber: string; production: boolean }) {
  const design: JerseyDesign = useMemo(() => migrateDesign(saved, template).design, [saved, template]);
  const { images, version } = useDesignAssets(design);
  const players = useMemo(() => (item.players?.length ? item.players : [{ name: "", number: "", size: "M" }]), [item.players]);
  const [playerIndex, setPlayerIndex] = useState(0);
  const player = players[Math.min(playerIndex, players.length - 1)];
  const [mockup, setMockup] = useState<string | null>(null);
  const [dpi, setDpi] = useState<PrintDpi>(150);
  const [format, setFormat] = useState<PrintFormat>("png");
  const [grade, setGrade] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (version === 0) return;
    const canvas = renderMockup(template, design, images, player, 1400, { background: "#f4f6f9" });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the image is drawn from loaded assets
    setMockup(canvas.toDataURL("image/png"));
  }, [template, design, images, version, player]);

  // Muat turun gambar mockup.
  function downloadMockup() {
    const canvas = renderMockup(template, design, images, player, 2400, { background: "#ffffff" });
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${fileName(orderNumber)}_mockup${player.number ? `_${fileName(player.number)}` : ""}.png`);
    }, "image/png");
  }

  // Jana dan muat turun ZIP fail cetakan semua saiz.
  async function downloadPrintFiles() {
    if (progress) return;
    setError("");
    setProgress("Preparing…");
    try {
      const zip = await buildPrintZip({
        template,
        design,
        images,
        players,
        dpi,
        format,
        grade,
        orderNumber,
        itemLabel: `${item.itemName ?? "Custom jersey"} (${item.quantity} pcs)`,
        fabricName: item.fabricName,
        onProgress: (done, total) => setProgress(`Drawing ${done} of ${total}…`),
      });
      downloadBlob(zip, `${fileName(orderNumber)}_item-${item.id}_print-files_${format}_${dpi}dpi${grade ? "_graded" : ""}.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create the print files.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Design mockup (2D)</p>
        <div className="flex flex-wrap items-center gap-2">
          {players.length > 1 && (
            <select
              aria-label="Show jersey of"
              value={playerIndex}
              onChange={(event) => setPlayerIndex(Number(event.target.value))}
              className="h-8 max-w-[12rem] rounded-md border bg-background px-2 text-xs"
            >
              {players.map((entry, index) => (
                <option key={index} value={index}>
                  {[entry.number && `#${entry.number}`, entry.name || (entry.number ? "" : `Jersey ${index + 1}`), `(${entry.size})`].filter(Boolean).join(" ")}
                </option>
              ))}
            </select>
          )}
          <Button type="button" size="sm" variant="outline" disabled={!mockup} onClick={downloadMockup}>
            <Download className="mr-1.5 size-4" /> PNG
          </Button>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border bg-[#f4f6f9]">
        {mockup ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mockup} alt="Flat 2D mockup of the jersey design: front, back and other parts" className="block h-auto w-full" />
        ) : (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-neutral-500">
            <Loader2 className="size-4 animate-spin" /> Drawing…
          </p>
        )}
      </div>

      {production && (
        <div className="rounded-xl border border-brand-strong/40 bg-brand/[.06] p-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <FileArchive className="size-4" /> Production print files
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Every part at real size with 0.5 cm bleed and a cut line, graded to each size (or all at size {template.size}). Parts with a name or number come once per player. Includes a README and players.csv.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              aria-label="Print resolution"
              value={dpi}
              disabled={Boolean(progress)}
              onChange={(event) => setDpi(Number(event.target.value) as PrintDpi)}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              {PRINT_DPI_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} DPI{option === 150 ? " (recommended)" : option === 300 ? " (slow, large)" : ""}
                </option>
              ))}
            </select>
            <select
              aria-label="File format"
              value={format}
              disabled={Boolean(progress)}
              onChange={(event) => setFormat(event.target.value as PrintFormat)}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              {PRINT_FORMATS.map((option) => (
                <option key={option} value={option}>
                  {PRINT_FORMAT_LABELS[option]}
                </option>
              ))}
            </select>
            <label className="flex h-9 items-center gap-2 rounded-md border bg-background px-2.5 text-sm">
              <input type="checkbox" checked={grade} disabled={Boolean(progress)} onChange={(event) => setGrade(event.target.checked)} className="size-4 accent-brand" />
              Grade to each size
            </label>
            <Button type="button" size="sm" disabled={version === 0 || Boolean(progress)} onClick={downloadPrintFiles}>
              {progress ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Download className="mr-1.5 size-4" />}
              {progress ?? "Download ZIP"}
            </Button>
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}
