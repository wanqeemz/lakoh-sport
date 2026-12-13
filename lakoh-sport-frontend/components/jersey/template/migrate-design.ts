// PINDAH REKA BENTUK: tukar reka bentuk lama ke format baru, atau ke gaya jersi lain
// (kedudukan logo disesuaikan).
import {
  DESIGN_VERSION,
  JERSEY_PIECES,
  designStyle,
  pieceColor,
  splitLettering,
  type DesignLayer,
  type JerseyDesign,
  type JerseyPiece,
  type TemplateDesign,
} from "@/lib/jersey-design";
import type { JerseyTemplate } from "./jersey-template";

/**
 * Moving a design between templates (changing the jersey style, or opening a
 * design saved on the old shared template). Each item keeps its place relative
 * to its piece: same spot as a fraction of the piece's width and height, scaled
 * with the piece. Items on pieces the new jersey doesn't have are dropped.
 */

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Piece boxes of the old shared template (design format v2). */
const LEGACY_BOXES: Partial<Record<JerseyPiece, Box>> = {
  FRONT: { x0: 6.34, y0: 30.54, x1: 35.73, y1: 68.17 },
  BACK: { x0: 37.77, y0: 30.11, x1: 67.78, y1: 68.61 },
  SLEEVE_LEFT: { x0: 23.79, y0: 12.39, x1: 44.51, y1: 25.16 },
  SLEEVE_RIGHT: { x0: 45.05, y0: 12.68, x1: 65.76, y1: 25.46 },
  COLLAR: { x0: 7.52, y0: 2.81, x1: 26.03, y1: 17.55 },
  CUFF_LEFT: { x0: 48.65, y0: 6.87, x1: 69.17, y1: 7.95 },
  CUFF_RIGHT: { x0: 48.48, y0: 9.08, x1: 69, y1: 10.15 },
  WAIST: { x0: 40.26, y0: 3.1, x1: 68.18, y1: 6.16 },
};

function remapLayer(layer: DesignLayer, from: Box, to: Box): DesignLayer {
  const [fw, fh, tw, th] = [from.x1 - from.x0, from.y1 - from.y0, to.x1 - to.x0, to.y1 - to.y0];
  const x = to.x0 + ((layer.x - from.x0) / fw) * tw;
  const y = to.y0 + ((layer.y - from.y0) / fh) * th;
  const k = Math.sqrt((tw / fw) * (th / fh));
  if (layer.kind !== "image") return { ...layer, x, y, size: Math.min(60, Math.max(0.5, layer.size * k)) };
  // A full design that covered its piece keeps covering it.
  if (layer.w >= fw * 0.95 && layer.h >= fh * 0.95 && !layer.rotation) {
    const aspect = layer.w / layer.h;
    const w = aspect > tw / th ? th * aspect : tw;
    return { ...layer, x: (to.x0 + to.x1) / 2, y: (to.y0 + to.y1) / 2, w, h: w / aspect };
  }
  return { ...layer, x, y, w: layer.w * k, h: layer.h * k };
}

function remapLayers(layers: DesignLayer[], fromBox: (piece: JerseyPiece) => Box | undefined, to: JerseyTemplate) {
  const kept: DesignLayer[] = [];
  let dropped = 0;
  for (const layer of layers) {
    const from = fromBox(layer.piece);
    const target = to.pieces[layer.piece];
    if (!from || !target) {
      dropped++;
      continue;
    }
    kept.push(remapLayer(layer, from, target.bbox));
  }
  return { layers: kept, dropped };
}

/** Every piece gets a colour (new pieces start in the front colour). */
function allColors(design: Pick<JerseyDesign, "colors">) {
  return Object.fromEntries(JERSEY_PIECES.map((piece) => [piece, pieceColor(design, piece)])) as Record<JerseyPiece, string>;
}

/** A saved design ready for the editor on `template` (which must be its style's template). */
// Kemas kini reka bentuk lama ke format semasa.
export function migrateDesign(design: TemplateDesign, template: JerseyTemplate): { design: JerseyDesign; dropped: number } {
  if (design.version === DESIGN_VERSION) {
    return { design: { ...design, colors: allColors(design), lettering: splitLettering(design.lettering) }, dropped: 0 };
  }
  const { layers, dropped } = remapLayers(design.layers, (piece) => LEGACY_BOXES[piece], template);
  return {
    design: {
      ...design,
      version: DESIGN_VERSION,
      style: designStyle(design),
      colors: allColors(design),
      lettering: splitLettering(design.lettering),
      layers,
    },
    dropped,
  };
}

/** The same design on another jersey style. */
// Tukar gaya jersi (kolar/lengan) dan sesuaikan kedudukan lapisan.
export function switchTemplate(design: JerseyDesign, from: JerseyTemplate, to: JerseyTemplate): { design: JerseyDesign; dropped: number } {
  const { layers, dropped } = remapLayers(design.layers, (piece) => from.pieces[piece]?.bbox, to);
  return { design: { ...design, style: to.style, colors: allColors(design), layers }, dropped };
}

/** Style a stored design is drawn on (used to pick which template to load). */
export function storedDesignStyle(design: TemplateDesign) {
  return designStyle(design);
}
