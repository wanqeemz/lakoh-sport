// FAIL CETAKAN untuk kilang: lukis setiap bahagian jersi mengikut saiz (grading)
// dan bungkus semuanya dalam satu fail ZIP.
import type { JerseyTemplate, Point, TemplatePiece } from "@/components/jersey/template/jersey-template";
import { renderTemplate, smoothPiecePath, type Player } from "@/components/jersey/template/render-template";
import { COLLAR_LABELS, SLEEVE_LABELS, pieceLabel, printsNames, type JerseyDesign, type JerseyPiece } from "@/lib/jersey-design";
import { JERSEY_SIZE_CHART, JERSEY_SIZES } from "@/lib/custom-jersey";
import { encodePrintFile, PRINT_FORMAT_LABELS, type PrintFormat } from "@/lib/print-formats";
import { createZip, type ZipEntry } from "@/lib/zip";

/**
 * 2D mockups and production print files, drawn with the same renderer as the
 * designer and the 3D shirt, so the files match what the customer approved.
 */

export const PRINT_DPI_OPTIONS = [100, 150, 200, 300] as const;
export type PrintDpi = (typeof PRINT_DPI_OPTIONS)[number];

// Colour and artwork run this far past each cut line.
const PRINT_BLEED_CM = 0.5;

type PrintPlayer = { name: string; number: string; size: string };

// Grading follows the custom jersey size chart (the one customers see in the Size Guide).
const GRADING_CHART: Record<string, { width: number; length: number }> = JERSEY_SIZE_CHART;

// Body parts grade by width and length separately; the rest (sleeves, trims) evenly.
const BODY_PIECES = new Set<JerseyPiece>(["FRONT", "BACK", "SIDE_LEFT", "SIDE_RIGHT"]);

/** Width and length factors from the template's size to `size`, or null when the size is not in the chart. */
// Faktor besar/kecil bagi setiap saiz berbanding saiz templat.
export function gradeFactors(templateSize: string, size: string) {
  const from = GRADING_CHART[templateSize] ?? GRADING_CHART.M;
  const to = GRADING_CHART[size];
  if (!to) return null;
  return { sx: to.width / from.width, sy: to.length / from.length };
}

/**
 * The template and design with one part graded to `size`: the outline is
 * scaled about the part's centre and logos, names and numbers move with it.
 * They keep their size on bigger jerseys and shrink in step on smaller ones
 * (so they never run into each other on kids' sizes); artwork covering most
 * of the part is scaled to keep covering it.
 */
function gradePiece(template: JerseyTemplate, design: JerseyDesign, key: JerseyPiece, size: string | undefined) {
  const factors = size ? gradeFactors(template.size, size) : null;
  const piece = template.pieces[key];
  if (!factors || !piece) return { template, design };
  const even = (factors.sx + factors.sy) / 2;
  const sx = BODY_PIECES.has(key) ? factors.sx : even;
  const sy = BODY_PIECES.has(key) ? factors.sy : even;
  if (sx === 1 && sy === 1) return { template, design };

  const { x: cx, y: cy } = piece.center;
  const move = ([x, y]: Point): Point => [cx + (x - cx) * sx, cy + (y - cy) * sy];
  const [x0, y0] = move([piece.bbox.x0, piece.bbox.y0]);
  const [x1, y1] = move([piece.bbox.x1, piece.bbox.y1]);
  const graded: TemplatePiece = { ...piece, islands: piece.islands.map((island) => island.map(move)), bbox: { x0, y0, x1, y1 } };
  const pieceWidth = piece.bbox.x1 - piece.bbox.x0;
  const pieceHeight = piece.bbox.y1 - piece.bbox.y0;
  const layers = design.layers.map((layer) => {
    if (layer.piece !== key) return layer;
    const [x, y] = move([layer.x, layer.y]);
    if (layer.kind === "image" && (layer.w >= pieceWidth * 0.6 || layer.h >= pieceHeight * 0.6)) {
      const k = Math.max(sx, sy);
      return { ...layer, x, y, w: layer.w * k, h: layer.h * k };
    }
    const k = Math.min(1, sx, sy);
    if (layer.kind === "image") return { ...layer, x, y, w: layer.w * k, h: layer.h * k };
    return { ...layer, x, y, size: layer.size * k };
  });
  return { template: { ...template, pieces: { ...template.pieces, [key]: graded } }, design: { ...design, layers } };
}

/** One pattern piece at real size (graded to `size` when given) with bleed and a cut line. */
// Lukis satu bahagian jersi pada kanvas untuk dicetak.
export function renderPrintPiece(
  baseTemplate: JerseyTemplate,
  baseDesign: JerseyDesign,
  images: Map<string, CanvasImageSource>,
  player: Player,
  key: JerseyPiece,
  dpi: number,
  size?: string
) {
  const { template, design } = gradePiece(baseTemplate, baseDesign, key, size);
  const piece = template.pieces[key];
  if (!piece) return null;
  const scale = (template.cmPerUnit / 2.54) * dpi; // pixels per template unit
  const bleed = PRINT_BLEED_CM / template.cmPerUnit;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((piece.bbox.x1 - piece.bbox.x0 + bleed * 2) * scale);
  canvas.height = Math.ceil((piece.bbox.y1 - piece.bbox.y0 + bleed * 2) * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not create the print file.");
  renderTemplate(ctx, {
    template,
    design,
    images,
    player,
    transform: [scale, 0, 0, scale, (bleed - piece.bbox.x0) * scale, (bleed - piece.bbox.y0) * scale],
    mode: "texture",
    pieces: [key],
    bleedPx: bleed * scale,
    cutLine: true,
  });
  return canvas;
}

const safe = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");

const sizeRank = (size: string) => {
  const index = (JERSEY_SIZES as readonly string[]).indexOf(size);
  return index === -1 ? JERSEY_SIZES.length : index;
};

/**
 * ZIP with every piece of every jersey at real size. Parts with a name or
 * number are made once per player; the rest once per size when grading (or
 * once for the whole order item when not).
 */
// Bina fail ZIP yang mengandungi semua fail cetakan untuk satu pesanan.
export async function buildPrintZip(options: {
  template: JerseyTemplate;
  design: JerseyDesign;
  images: Map<string, CanvasImageSource>;
  players: PrintPlayer[];
  dpi: PrintDpi;
  format: PrintFormat;
  /** Grade each part to the player's size (from JERSEY_SIZE_CHART). */
  grade: boolean;
  orderNumber: string;
  itemLabel: string;
  fabricName?: string | null;
  onProgress?: (done: number, total: number) => void;
}): Promise<Blob> {
  const { template, design, images, players, dpi, format, grade } = options;
  const withNames = printsNames(design);
  const lettered = new Set<JerseyPiece>(
    withNames ? design.layers.flatMap((layer) => (layer.kind === "image" ? [] : [layer.piece])) : []
  );
  const keys = template.pieceKeys.filter((key) => template.pieces[key]?.islands.length);
  const shared = keys.filter((key) => !lettered.has(key));
  const perPlayer = keys.filter((key) => lettered.has(key));

  const sizes = new Map<string, number>();
  for (const player of [...players].sort((a, b) => sizeRank(a.size) - sizeRank(b.size))) sizes.set(player.size, (sizes.get(player.size) ?? 0) + 1);
  const ungraded = grade ? [...sizes.keys()].filter((size) => !gradeFactors(template.size, size)) : [];

  const total = shared.length * (grade ? sizes.size : 1) + perPlayer.length * players.length;
  let done = 0;
  const entries: ZipEntry[] = [];
  const blank: Player = { name: "", number: "" };
  const extension = format === "tiff" ? "tif" : format;

  const add = async (folder: string, key: JerseyPiece, player: Player, size: string | undefined) => {
    const canvas = renderPrintPiece(template, design, images, player, key, dpi, size);
    if (canvas) entries.push({ name: `${folder}/${safe(pieceLabel(key, template.style))}.${extension}`, data: await encodePrintFile(canvas, format, dpi) });
    done += 1;
    options.onProgress?.(done, total);
    // Let the page breathe between big images.
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  if (grade) {
    for (const [size, count] of sizes) for (const key of shared) await add(`sizes/${safe(size)}_print-x${count}`, key, blank, size);
  } else {
    for (const key of shared) await add(`all-jerseys`, key, blank, undefined);
  }
  for (const [index, player] of players.entries()) {
    const folder = `players/${String(index + 1).padStart(2, "0")}_${player.size}_${safe(player.number) || "NO-NUMBER"}_${safe(player.name) || "NO-NAME"}`;
    for (const key of perPlayer) await add(folder, key, player, grade ? player.size : undefined);
  }

  const chart = (size: string) => {
    const row = GRADING_CHART[size];
    return row ? `${size.padEnd(4)} width ${row.width} cm, length ${row.length} cm` : `${size.padEnd(4)} not in the chart: printed at size ${template.size}`;
  };
  const readme = [
    `LAKOH SPORT - PRODUCTION PRINT FILES`,
    `Order: ${options.orderNumber}`,
    `Item: ${options.itemLabel}`,
    `Style: ${COLLAR_LABELS[design.style.collar]}, ${SLEEVE_LABELS[design.style.sleeves]}`,
    options.fabricName ? `Fabric: ${options.fabricName}` : null,
    `Jerseys: ${players.length} (${[...sizes].map(([size, count]) => `${size} x${count}`).join(", ")})`,
    withNames ? null : `WITHOUT NAME & NUMBER - plain jerseys.`,
    ``,
    `Format: ${PRINT_FORMAT_LABELS[format]}, ${dpi} DPI, real size (1:1). ${format === "png" ? "Transparent outside the parts." : "White outside the parts."} RGB colour.`,
    `Bleed: ${PRINT_BLEED_CM} cm past the cut line (thin black/white outline).`,
    grade
      ? `Sizes: every part is graded to its size from the size ${template.size} pattern. Logos, names and numbers keep their size on bigger sizes and shrink in step on smaller ones; full-part artwork is scaled to cover.`
      : `Sizes: NOT graded - every part is the size ${template.size} pattern. Grade each part to the player's size before printing.`,
    ``,
    grade
      ? `sizes/        parts that are the same on every jersey, one folder per size: print the number in the folder name (x3 = 3 of each).`
      : `all-jerseys/  parts that are the same on every jersey: print ${players.length} of each.`,
    perPlayer.length ? `players/      parts with the player's name or number: one folder per jersey (size_number_name).` : null,
    ...(grade ? [``, `Grading chart (flat body width x length; sleeves and trims scale evenly, check the fit):`, ...[...sizes.keys()].map(chart)] : []),
    ungraded.length ? `WARNING: ${ungraded.join(", ")} not in the grading chart - those parts are at size ${template.size}.` : null,
    ``,
    `Players:`,
    ...players.map((player, index) => `${String(index + 1).padStart(2, "0")}  ${player.size.padEnd(4)} ${player.number.padEnd(3) || "-  "} ${player.name || "-"}`),
  ]
    .filter((line): line is string => line !== null)
    .join("\r\n");
  entries.unshift({ name: "README.txt", data: readme });
  entries.push({
    name: "players.csv",
    data: ["No,Size,Number,Name", ...players.map((player, index) => `${index + 1},${player.size},${player.number},"${player.name.replace(/"/g, '""')}"`)].join("\r\n"),
  });

  return createZip(entries);
}

/**
 * Flat 2D mockup: front and back side by side, the other parts underneath,
 * all at the same scale with their names. Returns a canvas `width` pixels wide.
 */
// Lukis gambar mockup jersi (depan dan belakang).
export function renderMockup(
  template: JerseyTemplate,
  design: JerseyDesign,
  images: Map<string, CanvasImageSource>,
  player: Player,
  width: number,
  options: { background?: string; labelColor?: string } = {}
) {
  const pad = 2.5;
  const gap = 3;
  const labelSpace = 3.8; // room for a two-line label (narrow parts)
  const box = (key: JerseyPiece) => {
    const piece = template.pieces[key]!;
    return { key, piece, w: piece.bbox.x1 - piece.bbox.x0, h: piece.bbox.y1 - piece.bbox.y0 };
  };
  const keys = template.pieceKeys.filter((key) => template.pieces[key]?.islands.length);
  const main = keys.filter((key) => key === "FRONT" || key === "BACK").map(box);
  const rest = keys.filter((key) => key !== "FRONT" && key !== "BACK").map(box);

  const rowWidth = Math.max(main.reduce((sum, item) => sum + item.w, 0) + gap * Math.max(0, main.length - 1), 10);
  // Shelf-pack the smaller parts into rows no wider than the front + back row.
  const rows: { items: typeof rest; h: number }[] = [];
  for (const item of rest) {
    const row = rows.at(-1);
    const used = row ? row.items.reduce((sum, other) => sum + other.w, 0) + gap * row.items.length : Infinity;
    if (row && used + item.w <= rowWidth) {
      row.items.push(item);
      row.h = Math.max(row.h, item.h);
    } else rows.push({ items: [item], h: item.h });
  }
  const mainHeight = Math.max(0, ...main.map((item) => item.h));
  const totalWidth = rowWidth + pad * 2;
  const totalHeight = pad * 2 + labelSpace + mainHeight + rows.reduce((sum, row) => sum + gap + labelSpace + row.h, 0);

  const scale = width / totalWidth;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(totalWidth * scale);
  canvas.height = Math.round(totalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const draw = (item: (typeof main)[number], x: number, y: number) => {
    renderTemplate(ctx, {
      template,
      design,
      images,
      player,
      transform: [scale, 0, 0, scale, (x - item.piece.bbox.x0) * scale, (y - item.piece.bbox.y0) * scale],
      mode: "texture",
      pieces: [item.key],
      bleedPx: 0,
    });
    // Soft outline so light parts show on a light background.
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, (x - item.piece.bbox.x0) * scale, (y - item.piece.bbox.y0) * scale);
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeStyle = "rgba(15,20,31,0.28)";
    ctx.stroke(smoothPiecePath(item.piece));
    ctx.restore();
    ctx.save();
    ctx.fillStyle = options.labelColor ?? "#5b6170";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    // Narrow parts (side panels) have little room: wrap the label onto two
    // lines, then shrink it if needed, so neighbouring labels never overlap.
    const label = pieceLabel(item.key, template.style).toUpperCase();
    const room = (item.w + gap * 0.8) * scale;
    let size = Math.max(11, Math.round(1.1 * scale));
    const setFont = () => (ctx.font = `600 ${size}px system-ui, sans-serif`);
    setFont();
    let lines = [label];
    if (ctx.measureText(label).width > room && label.includes(" ")) {
      const words = label.split(" ");
      const cut = Math.ceil(words.length / 2);
      lines = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
    }
    const widest = () => Math.max(...lines.map((line) => ctx.measureText(line).width));
    while (widest() > room && size > 8) {
      size -= 1;
      setFont();
    }
    const lineHeight = size * 1.15;
    lines.forEach((line, index) => {
      ctx.fillText(line, (x + item.w / 2) * scale, (y - 0.6) * scale - (lines.length - 1 - index) * lineHeight);
    });
    ctx.restore();
  };

  let x = pad;
  let y = pad + labelSpace;
  for (const item of main) {
    draw(item, x, y + (mainHeight - item.h));
    x += item.w + gap;
  }
  y += mainHeight;
  for (const row of rows) {
    y += gap + labelSpace;
    const used = row.items.reduce((sum, item) => sum + item.w, 0) + gap * (row.items.length - 1);
    x = pad + (rowWidth - used) / 2;
    for (const item of row.items) {
      draw(item, x, y);
      x += item.w + gap;
    }
    y += row.h;
  }
  return canvas;
}
