// LUKIS TEMPLAT: lukis warna, logo, nama dan nombor pada kanvas
// (digunakan untuk tekstur 3D, pratonton dan fail cetakan).
import { letteringStyle, pieceColor, pieceLabel, printOrder, type DesignLayer, type JerseyDesign, type JerseyPiece, type LetteringLayer } from "@/lib/jersey-design";
import { canvasFont } from "./lettering-fonts";
import type { JerseyTemplate, Point, TemplatePiece } from "./jersey-template";

/**
 * Draws a jersey design onto a canvas.
 *
 * One renderer serves the 2D editor, the 3D texture and print files, so what the
 * customer sees on the template is exactly what lands on the shirt. Everything
 * is drawn in template units through `transform` (template → canvas pixels).
 */

/** [a, b, c, d, e, f] as in CanvasRenderingContext2D.setTransform. */
// Transform: matriks 2D [a, b, c, d, e, f] untuk tukar unit templat kepada piksel kanvas (skala dan anjakan).
export type Transform = [number, number, number, number, number, number];

// Player: nama dan nombor pemain yang sedang dipratonton.
export type Player = { name: string; number: string };

// RenderOptions: apa yang perlu dilukis: templat, reka bentuk, gambar yang sudah dimuat, pemain, transform, dan mod (editor, tekstur 3D atau cetakan).
export type RenderOptions = {
  template: JerseyTemplate;
  design: JerseyDesign;
  /** Loaded images by file URL (missing ones are skipped or shown as placeholders). */
  images: Map<string, CanvasImageSource>;
  player: Player;
  transform: Transform;
  /**
   * "texture": print only (bleeds each piece a little past its outline so seams
   * don't show on the 3D shirt). "editor": adds the sheet, outlines and labels.
   */
  mode: "texture" | "editor";
  /** Editor only: pieces to draw highlighted. */
  highlightPiece?: JerseyPiece | null;
  /** Editor only: show "NAME" / "10" when the player has none, so it can be placed. */
  placeholders?: boolean;
  /** Editor only: a centimetre grid with a ruler along the sheet edges. */
  grid?: boolean;
  /**
   * Editor only: the print safe zone. A red band along each piece's edge (cut and
   * sewn there, so artwork may be lost) and a yellow line where the safe area starts.
   */
  safeZone?: boolean;
  /** Only draw these pieces (print files). Defaults to all the pieces of the template. */
  pieces?: readonly JerseyPiece[];
  /** Texture only: how far (in pixels) colour and artwork run past each outline. */
  bleedPx?: number;
  /** Texture only: draw the piece outline as a thin cut line (print files). */
  cutLine?: boolean;
};

const EDGE_BLEED_PX = 4;

// FUNGSI: piecePath - tukar garis bentuk bahagian kepada Path2D (laluan kanvas) untuk mengisi warna dan memotong gambar.
function piecePath(piece: TemplatePiece) {
  const path = new Path2D();
  for (const island of piece.islands) {
    island.forEach(([x, y], index) => (index === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
    path.closePath();
  }
  return path;
}

const pathCache = new WeakMap<TemplatePiece, Path2D>();
// FUNGSI: cachedPiecePath - sama seperti piecePath, tetapi disimpan supaya tidak dikira semula setiap kali dilukis.
function cachedPiecePath(piece: TemplatePiece) {
  let path = pathCache.get(piece);
  if (!path) {
    path = piecePath(piece);
    pathCache.set(piece, path);
  }
  return path;
}

/**
 * The outline with its pixel steps rounded off (Chaikin corner cutting), for
 * cut lines and mockup outlines. The fill keeps the exact outline.
 */
const smoothCache = new WeakMap<TemplatePiece, Path2D>();
// FUNGSI: smoothPiecePath - versi garis bentuk yang dilicinkan, untuk garis potong yang kemas pada fail cetakan.
export function smoothPiecePath(piece: TemplatePiece) {
  let path = smoothCache.get(piece);
  if (path) return path;
  path = new Path2D();
  for (const island of piece.islands) {
    // Split long edges first, so real corners stay sharp (only the small steps get rounded).
    let points: Point[] = [];
    for (let i = 0; i < island.length; i++) {
      const [x0, y0] = island[i];
      const [x1, y1] = island[(i + 1) % island.length];
      const parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2));
      for (let k = 0; k < parts; k++) points.push([x0 + ((x1 - x0) * k) / parts, y0 + ((y1 - y0) * k) / parts]);
    }
    for (let round = 0; round < 3 && points.length >= 3; round++) {
      const next: Point[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i];
        const [x1, y1] = points[(i + 1) % points.length];
        next.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
      }
      points = next;
    }
    points.forEach(([x, y], index) => (index === 0 ? path!.moveTo(x, y) : path!.lineTo(x, y)));
    path.closePath();
  }
  smoothCache.set(piece, path);
  return path;
}

/** Scale of the transform (pixels per template unit). */
// FUNGSI: transformScale - berapa piksel bagi satu unit templat dalam transform ini.
function transformScale([a, b]: Transform) {
  return Math.hypot(a, b);
}

/** Text shown for a lettering layer, or "" when there is nothing to print. */
// Teks sebenar bagi lapisan tulisan (nama/nombor pemain).
// FUNGSI: letteringText - teks sebenar untuk lapisan nama/nombor bagi pemain itu (atau contoh "NAME"/"10" jika kosong dalam editor).
export function letteringText(layer: LetteringLayer, player: Player, placeholders = false) {
  const value = layer.kind === "name" ? player.name.trim().toUpperCase() : player.number.trim();
  if (value) return value;
  return placeholders ? (layer.kind === "name" ? "NAME" : "10") : "";
}

let measureContext: CanvasRenderingContext2D | null = null;

/** Size of a lettering layer in template units (for hit-testing and handles). */
// FUNGSI: letteringBox - kotak sempadan tulisan nama/nombor, untuk memilih dan menyeret di editor.
export function letteringBox(layer: LetteringLayer, design: JerseyDesign, player: Player) {
  if (typeof document === "undefined") return { w: layer.size * 3, h: layer.size };
  measureContext ??= document.createElement("canvas").getContext("2d");
  const text = letteringText(layer, player, true);
  if (!measureContext) return { w: layer.size * text.length * 0.6, h: layer.size };
  measureContext.font = canvasFont(letteringStyle(design, layer.kind).font, 100);
  const width = measureContext.measureText(text).width / 100;
  return { w: width * layer.size, h: layer.size * 0.8 };
}

// Lukis satu lapisan (gambar atau tulisan).
/**
 * FUNGSI: drawLayer
 * APA: Lukis satu lapisan reka bentuk: gambar (logo atau design penuh) atau tulisan (nama/nombor dengan fon,
 *   warna dan garis luar yang dipilih), dengan kedudukan, saiz dan putaran lapisan itu.
 * Lapisan dipotong (clip) kepada bentuk bahagiannya, supaya tidak terkeluar dari kain.
 */
function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: DesignLayer,
  options: RenderOptions,
  pixelsPerUnit: number
) {
  ctx.save();
  ctx.translate(layer.x, layer.y);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  if (layer.kind === "image") {
    const image = options.images.get(layer.fileUrl);
    if (image) {
      ctx.drawImage(image, -layer.w / 2, -layer.h / 2, layer.w, layer.h);
    } else if (options.mode === "editor") {
      ctx.fillStyle = "rgba(148,163,184,0.35)";
      ctx.fillRect(-layer.w / 2, -layer.h / 2, layer.w, layer.h);
    }
  } else {
    const text = letteringText(layer, options.player, options.placeholders);
    if (text) {
      // Draw text at real pixel size (tiny font sizes scaled up can render blurry).
      const k = Math.max(1, pixelsPerUnit);
      ctx.scale(1 / k, 1 / k);
      const { font, color, outline } = letteringStyle(options.design, layer.kind);
      ctx.font = canvasFont(font, layer.size * k);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = options.placeholders && !letteringText(layer, options.player) ? 0.45 : 1;
      if (outline) {
        ctx.lineJoin = "round";
        ctx.lineWidth = layer.size * k * 0.14;
        ctx.strokeStyle = outline;
        ctx.strokeText(text, 0, 0);
      }
      ctx.fillStyle = color;
      ctx.fillText(text, 0, 0);
    }
  }
  ctx.restore();
}

// Scratch canvas for texture mode (one piece at a time).
let scratch: HTMLCanvasElement | null = null;
let maskCanvas: HTMLCanvasElement | null = null;

// Lukis keseluruhan templat jersi.
/**
 * FUNGSI: renderTemplate (PELUKIS UTAMA)
 * APA: Lukis seluruh reka bentuk jersi pada kanvas.
 * SATU PELUKIS UNTUK TIGA TUJUAN:
 *   - editor 2D (corak rata yang pelanggan lihat dan sunting),
 *   - tekstur 3D (kanvas ini dibalut pada model 3D oleh custom-jersey-3d.tsx),
 *   - fail cetakan untuk kilang.
 *   Kerana kod yang sama digunakan, apa yang pelanggan lihat ialah apa yang dicetak.
 * URUTAN: warna setiap bahagian -> lapisan gambar (design penuh dahulu, kemudian logo) -> nama dan nombor (sentiasa di atas)
 *   -> dalam mod editor sahaja: grid, garis zon selamat dan garis potong.
 */
export function renderTemplate(ctx: CanvasRenderingContext2D, options: RenderOptions) {
  const { template, design, transform, mode } = options;
  const pixelsPerUnit = transformScale(transform);
  const keys = (options.pieces ?? template.pieceKeys).filter((key) => template.pieces[key]);

  ctx.save();
  ctx.setTransform(...transform);

  if (mode === "editor") {
    ctx.fillStyle = "#1f2430";
    ctx.fillRect(0, 0, template.width, template.height);
  }

  for (const key of keys) {
    const piece = template.pieces[key]!;
    if (!piece.islands.length) continue;
    const path = cachedPiecePath(piece);
    // Names and numbers always print on top of images.
    const layers = printOrder(design.layers).filter((layer) => layer.piece === key);

    if (mode === "editor") {
      // Background colour + layers clipped to the piece.
      ctx.save();
      ctx.clip(path);
      ctx.fillStyle = pieceColor(design, key);
      ctx.fill(path);
      for (const layer of layers) drawLayer(ctx, layer, options, pixelsPerUnit);
      if (options.safeZone) {
        ctx.lineJoin = "round";
        ctx.lineWidth = safeMargin(template, piece) * 2;
        ctx.strokeStyle = "rgba(239,68,68,0.3)";
        ctx.stroke(path);
      }
      ctx.restore();

      // Outline (+ highlight when selected).
      ctx.save();
      ctx.lineWidth = (options.highlightPiece === key ? 2.5 : 1) / pixelsPerUnit;
      ctx.strokeStyle = options.highlightPiece === key ? "#38bdf8" : "rgba(255,255,255,0.55)";
      ctx.setLineDash(options.highlightPiece === key ? [] : [4 / pixelsPerUnit, 3 / pixelsPerUnit]);
      ctx.stroke(path);
      ctx.restore();
      continue;
    }

    // Texture: paint the piece slightly beyond its outline (bleed) so texture
    // filtering at the seams never picks up the background.
    const bleed = (options.bleedPx ?? EDGE_BLEED_PX) / pixelsPerUnit;
    ctx.save();
    ctx.fillStyle = pieceColor(design, key);
    ctx.strokeStyle = pieceColor(design, key);
    ctx.lineWidth = bleed * 2;
    ctx.lineJoin = "round";
    ctx.fill(path);
    if (bleed > 0) ctx.stroke(path);
    ctx.restore();

    if (!layers.length) {
      if (options.cutLine) drawCutLine(ctx, smoothPiecePath(piece), pixelsPerUnit);
      continue;
    }

    // Draw the layers on a scratch canvas, keep only the (bled) piece shape, copy back.
    const pad = bleed * 2;
    const [a, b, c, d, e, f] = transform;
    const corners: Point[] = [
      [piece.bbox.x0 - pad, piece.bbox.y0 - pad],
      [piece.bbox.x1 + pad, piece.bbox.y0 - pad],
      [piece.bbox.x0 - pad, piece.bbox.y1 + pad],
      [piece.bbox.x1 + pad, piece.bbox.y1 + pad],
    ];
    const px = corners.map(([x, y]) => a * x + c * y + e);
    const py = corners.map(([x, y]) => b * x + d * y + f);
    const left = Math.floor(Math.min(...px));
    const top = Math.floor(Math.min(...py));
    const width = Math.ceil(Math.max(...px)) - left;
    const height = Math.ceil(Math.max(...py)) - top;
    if (width <= 0 || height <= 0) continue;

    scratch ??= document.createElement("canvas");
    scratch.width = width;
    scratch.height = height;
    const sctx = scratch.getContext("2d");
    if (!sctx) continue;
    sctx.setTransform(a, b, c, d, e - left, f - top);
    for (const layer of layers) drawLayer(sctx, layer, options, pixelsPerUnit);

    // Mask = piece shape + bleed (fill AND stroke), drawn on its own canvas so it
    // can be applied in ONE destination-in step. (Two separate destination-in
    // draws would keep only their overlap and wipe the inside of the piece.)
    maskCanvas ??= document.createElement("canvas");
    maskCanvas.width = width;
    maskCanvas.height = height;
    const mctx = maskCanvas.getContext("2d");
    if (!mctx) continue;
    mctx.setTransform(a, b, c, d, e - left, f - top);
    mctx.fillStyle = "#000";
    mctx.strokeStyle = "#000";
    mctx.lineWidth = bleed * 2;
    mctx.lineJoin = "round";
    mctx.fill(path);
    if (bleed > 0) mctx.stroke(path);

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = "destination-in";
    sctx.drawImage(maskCanvas, 0, 0);
    sctx.globalCompositeOperation = "source-over";

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scratch, left, top);
    ctx.restore();
    if (options.cutLine) drawCutLine(ctx, smoothPiecePath(piece), pixelsPerUnit);
  }

  if (mode === "editor" && options.safeZone) drawSafeLines(ctx, template, keys, transform, pixelsPerUnit);
  if (mode === "editor" && options.grid) drawGrid(ctx, template, pixelsPerUnit);

  if (mode === "editor") {
    // Piece labels, with each part's real size.
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const k = pixelsPerUnit;
    for (const key of keys) {
      const piece = template.pieces[key]!;
      if (!piece.islands.length) continue;
      ctx.save();
      ctx.translate(piece.center.x, piece.bbox.y0 - 0.4);
      ctx.scale(1 / k, 1 / k);
      ctx.font = `600 11px system-ui, sans-serif`;
      // Narrow parts get a shorter label so neighbouring labels don't run together.
      const name = pieceLabel(key, template.style).toUpperCase();
      const cm = (units: number) => Math.round(units * template.cmPerUnit);
      let label = `${name} · ${cm(piece.bbox.x1 - piece.bbox.x0)} × ${cm(piece.bbox.y1 - piece.bbox.y0)} CM`;
      const room = (piece.bbox.x1 - piece.bbox.x0) * k + 8;
      if (ctx.measureText(label).width > room) label = name;
      if (ctx.measureText(label).width > room) label = label.replace("LEFT ", "L. ").replace("RIGHT ", "R. ").replace(" PANEL", "");
      if (ctx.measureText(label).width > room) label = label.replace("L. ", "L").replace("R. ", "R").replace(/SIDE$/, "S");
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}

// --- Print safe zone ---------------------------------------------------------------

/** Keep logos and text this far from each piece's edge: it is cut and sewn there. */
// SAFE_MARGIN_CM: zon selamat 2 cm dari tepi kain. Logo dan tulisan di luar zon ini mungkin terpotong atau masuk ke jahitan.
export const SAFE_MARGIN_CM = 2;

/** Safe margin of a piece in template units (smaller on narrow parts like the collar). */
// FUNGSI: safeMargin - tukar 2 cm kepada unit templat bagi bahagian itu.
export function safeMargin(template: JerseyTemplate, piece: TemplatePiece) {
  const shortest = Math.min(piece.bbox.x1 - piece.bbox.x0, piece.bbox.y1 - piece.bbox.y0);
  return Math.min(SAFE_MARGIN_CM / template.cmPerUnit, shortest * 0.12);
}

let safeCanvas: HTMLCanvasElement | null = null;

/** Yellow line on the inner edge of each piece's safe margin (drawn off-screen, then copied). */
// FUNGSI: drawSafeLines - lukis garis putus-putus zon selamat dalam editor.
function drawSafeLines(ctx: CanvasRenderingContext2D, template: JerseyTemplate, keys: JerseyPiece[], transform: Transform, pixelsPerUnit: number) {
  safeCanvas ??= document.createElement("canvas");
  safeCanvas.width = ctx.canvas.width;
  safeCanvas.height = ctx.canvas.height;
  const sctx = safeCanvas.getContext("2d");
  if (!sctx) return;
  sctx.setTransform(...transform);
  sctx.lineJoin = "round";
  for (const key of keys) {
    const piece = template.pieces[key];
    if (!piece?.islands.length) continue;
    const path = cachedPiecePath(piece);
    const margin = safeMargin(template, piece);
    sctx.save();
    sctx.clip(path);
    // A wide yellow stroke, then the band erased: only a thin ring at the inner edge stays.
    sctx.lineWidth = margin * 2 + 4 / pixelsPerUnit;
    sctx.strokeStyle = "#facc15";
    sctx.stroke(path);
    sctx.globalCompositeOperation = "destination-out";
    sctx.lineWidth = margin * 2;
    sctx.stroke(path);
    sctx.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(safeCanvas, 0, 0);
  ctx.restore();
}

// FUNGSI: insideIsland - adakah titik berada di dalam satu pulau garis bentuk.
function insideIsland(island: Point[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = island.length - 1; i < island.length; j = i++) {
    const [xi, yi] = island[i];
    const [xj, yj] = island[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// FUNGSI: distanceToEdge - jarak terdekat dari titik ke tepi bahagian.
function distanceToEdge(island: Point[], x: number, y: number) {
  let best = Infinity;
  for (let i = 0, j = island.length - 1; i < island.length; j = i++) {
    const [x1, y1] = island[j];
    const [x2, y2] = island[i];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
  }
  return best;
}

/**
 * True when every point is on the piece and at least the safe margin from its
 * edge (pass an item's corners and edge middles to check the whole item).
 */
// Semak sama ada lapisan berada dalam zon selamat cetakan.
// FUNGSI: insideSafeZone - adakah semua bucu lapisan berada dalam zon selamat; jika tidak, designer menunjukkan amaran.
export function insideSafeZone(template: JerseyTemplate, key: JerseyPiece, points: { x: number; y: number }[]) {
  const piece = template.pieces[key];
  if (!piece?.islands.length) return true;
  const margin = safeMargin(template, piece) * 0.98;
  return points.every(({ x, y }) => piece.islands.some((island) => insideIsland(island, x, y) && distanceToEdge(island, x, y) >= margin));
}

/** Thin outline where the piece is cut (light and dark so it shows on any colour). */
// FUNGSI: drawCutLine - lukis garis potong di sekeliling setiap bahagian.
function drawCutLine(ctx: CanvasRenderingContext2D, path: Path2D, pixelsPerUnit: number) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = 3 / pixelsPerUnit;
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.stroke(path);
  ctx.lineWidth = 1.2 / pixelsPerUnit;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.stroke(path);
  ctx.restore();
}

/**
 * Centimetre grid over the whole sheet (thin line every 5 cm, stronger every
 * 10 cm) and a ruler with the 10 cm marks along the left and bottom edges.
 * Each line is drawn light-on-dark so it shows on any colour.
 */
// FUNGSI: drawGrid - grid ukuran (setiap 5 cm) untuk membantu meletakkan logo dalam editor.
function drawGrid(ctx: CanvasRenderingContext2D, template: JerseyTemplate, pixelsPerUnit: number) {
  const step = 5 / template.cmPerUnit; // 5 cm in template units
  const px = 1 / pixelsPerUnit;
  // Skip the 5 cm lines when they'd be closer than 6 px.
  const minor = step * pixelsPerUnit >= 6;
  ctx.save();
  for (const [offset, color] of [
    [px, "rgba(0,0,0,0.18)"],
    [0, "rgba(255,255,255,0.22)"],
  ] as const) {
    for (let i = 1; i * step < Math.max(template.width, template.height); i++) {
      const major = i % 2 === 0;
      if (!major && !minor) continue;
      ctx.strokeStyle = color;
      ctx.globalAlpha = major ? 1 : 0.5;
      ctx.lineWidth = px;
      ctx.beginPath();
      const v = i * step + offset;
      if (v < template.width) {
        ctx.moveTo(v, 0);
        ctx.lineTo(v, template.height);
      }
      if (v < template.height) {
        ctx.moveTo(0, v);
        ctx.lineTo(template.width, v);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Ruler labels every 10 cm (text drawn at screen size).
  const text = (label: string, x: number, y: number, align: CanvasTextAlign, baseline: CanvasTextBaseline) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(px, px);
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };
  for (let i = 2; i * step < Math.max(template.width, template.height); i += 2) {
    const v = i * step;
    if (v < template.width - 4 * step) text(`${i * 5}`, v, template.height - 2 * px, "center", "bottom");
    if (v < template.height) text(`${i * 5}`, 2 * px, v, "left", "middle");
  }
  text(`cm · size ${template.size}`, template.width - 3 * px, template.height - 2 * px, "right", "bottom");
  ctx.restore();
}

/** Transform that maps template units onto a UV texture of the given size (v flipped). */
// Penukaran koordinat templat kepada tekstur.
// FUNGSI: textureTransform - transform yang memetakan seluruh kertas corak ke kanvas tekstur segi empat bagi model 3D (sama dengan UV model).
export function textureTransform(template: JerseyTemplate, size: number): Transform {
  return [size / template.unitsPerU, 0, 0, -size / template.unitsPerV, 0, size];
}
