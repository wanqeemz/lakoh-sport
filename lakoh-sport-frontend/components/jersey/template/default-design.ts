// REKA BENTUK LALAI: nama, nombor dan susunan awal apabila designer dibuka.
import {
  DESIGN_VERSION,
  JERSEY_PIECES,
  newLayerId,
  type ImageLayer,
  type JerseyDesign,
  type JerseyPiece,
  type JerseyStyle,
  type LetteringLayer,
} from "@/lib/jersey-design";
import { templatePiece, type JerseyTemplate } from "./jersey-template";

/** Standard back lettering, placed by proportion of the back piece (works for every model). */
export function defaultNameLayer(template: JerseyTemplate): LetteringLayer {
  const { bbox, center } = templatePiece(template, "BACK");
  const h = bbox.y1 - bbox.y0;
  return { id: newLayerId(), kind: "name", piece: "BACK", x: center.x, y: bbox.y0 + h * 0.26, size: 3.4, rotation: 0 };
}

export function defaultNumberLayer(template: JerseyTemplate, piece: "FRONT" | "BACK"): LetteringLayer {
  const { bbox, center } = templatePiece(template, piece);
  const [w, h] = [bbox.x1 - bbox.x0, bbox.y1 - bbox.y0];
  return piece === "BACK"
    ? { id: newLayerId(), kind: "number", piece, x: center.x, y: bbox.y0 + h * 0.49, size: 12, rotation: 0 }
    : // Small chest number, on the wearer's left.
      { id: newLayerId(), kind: "number", piece, x: center.x + w * 0.18, y: bbox.y0 + h * 0.31, size: 4.5, rotation: 0 };
}

// Cipta reka bentuk lalai bagi satu gaya jersi.
export function createDefaultDesign(template: JerseyTemplate, style: JerseyStyle = template.style): JerseyDesign {
  return {
    version: DESIGN_VERSION,
    style,
    colors: Object.fromEntries(JERSEY_PIECES.map((piece) => [piece, "#F5F5F5"])) as Record<JerseyPiece, string>,
    layers: [defaultNameLayer(template), defaultNumberLayer(template, "BACK")],
    lettering: {
      name: { font: "VARSITY", color: "#111111", outline: null },
      number: { font: "VARSITY", color: "#111111", outline: null },
    },
  };
}

/** Size for a newly added image: a logo, or a design that fills the whole piece. */
// Letak gambar baru di tengah bahagian jersi.
export function placeNewImage(
  template: JerseyTemplate,
  piece: JerseyPiece,
  pixelWidth: number,
  pixelHeight: number,
  fill: boolean
): Pick<ImageLayer, "x" | "y" | "w" | "h" | "rotation"> {
  const { bbox, center } = templatePiece(template, piece);
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;
  const aspect = pixelWidth / Math.max(1, pixelHeight);

  if (fill) {
    // Cover the whole piece, cropping the overflow (like a sublimation print).
    const w = aspect > bw / bh ? bh * aspect : bw;
    return { x: center.x, y: center.y, w, h: w / aspect, rotation: 0 };
  }

  // Logo: about 40% of the piece, never taller than 40% of it.
  let w = Math.min(bw * 0.4, 12);
  if (w / aspect > bh * 0.4) w = bh * 0.4 * aspect;
  return { x: center.x, y: center.y, w, h: w / aspect, rotation: 0 };
}

/** Cover-fit an existing image to its piece (the "Fill piece" button). */
export function fillPiece(template: JerseyTemplate, layer: ImageLayer): ImageLayer {
  return { ...layer, ...placeNewImage(template, layer.piece, layer.pixelWidth, layer.pixelHeight, true) };
}
