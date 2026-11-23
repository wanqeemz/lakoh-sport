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
export type Transform = [number, number, number, number, number, number];

export type Player = { name: string; number: string };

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
  /** Only draw these pieces (print files). Defaults to all the pieces of the template. */
  pieces?: readonly JerseyPiece[];
};

const EDGE_BLEED_PX = 4;

function piecePath(piece: TemplatePiece) {
  const path = new Path2D();
  for (const island of piece.islands) {
    island.forEach(([x, y], index) => (index === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
    path.closePath();
  }
  return path;
}

const pathCache = new WeakMap<TemplatePiece, Path2D>();
function cachedPiecePath(piece: TemplatePiece) {
  let path = pathCache.get(piece);
  if (!path) {
    path = piecePath(piece);
    pathCache.set(piece, path);
  }
  return path;
}

/** Scale of the transform (pixels per template unit). */
function transformScale([a, b]: Transform) {
  return Math.hypot(a, b);
}

/** Text shown for a lettering layer, or "" when there is nothing to print. */
export function letteringText(layer: LetteringLayer, player: Player, placeholders = false) {
  const value = layer.kind === "name" ? player.name.trim().toUpperCase() : player.number.trim();
  if (value) return value;
  return placeholders ? (layer.kind === "name" ? "NAME" : "10") : "";
}

let measureContext: CanvasRenderingContext2D | null = null;

/** Size of a lettering layer in template units (for hit-testing and handles). */
export function letteringBox(layer: LetteringLayer, design: JerseyDesign, player: Player) {
  if (typeof document === "undefined") return { w: layer.size * 3, h: layer.size };
  measureContext ??= document.createElement("canvas").getContext("2d");
  const text = letteringText(layer, player, true);
  if (!measureContext) return { w: layer.size * text.length * 0.6, h: layer.size };
  measureContext.font = canvasFont(letteringStyle(design, layer.kind).font, 100);
  const width = measureContext.measureText(text).width / 100;
  return { w: width * layer.size, h: layer.size * 0.8 };
}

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
    const bleed = EDGE_BLEED_PX / pixelsPerUnit;
    ctx.save();
    ctx.fillStyle = pieceColor(design, key);
    ctx.strokeStyle = pieceColor(design, key);
    ctx.lineWidth = bleed * 2;
    ctx.lineJoin = "round";
    ctx.fill(path);
    ctx.stroke(path);
    ctx.restore();

    if (!layers.length) continue;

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
    mctx.stroke(path);

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = "destination-in";
    sctx.drawImage(maskCanvas, 0, 0);
    sctx.globalCompositeOperation = "source-over";

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scratch, left, top);
    ctx.restore();
  }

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

/**
 * Centimetre grid over the whole sheet (thin line every 5 cm, stronger every
 * 10 cm) and a ruler with the 10 cm marks along the left and bottom edges.
 * Each line is drawn light-on-dark so it shows on any colour.
 */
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
export function textureTransform(template: JerseyTemplate, size: number): Transform {
  return [size / template.unitsPerU, 0, 0, -size / template.unitsPerV, 0, size];
}
