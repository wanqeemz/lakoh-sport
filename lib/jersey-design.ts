// FORMAT REKA BENTUK JERSI (designer 3D): bahagian jersi, fon tulisan, gaya kolar/lengan,
// lapisan gambar dan tulisan, serta fungsi bantuan reka bentuk.
/**
 * Custom jersey design format (v3).
 *
 * The customer picks a jersey style (each style has its own 3D model) and
 * arranges images and lettering on the flat template of that model's sewn
 * pattern pieces. The 3D view is only an output of this template. Positions and
 * sizes are in template units: x grows to the right and y grows downwards
 * across the pattern sheet. 1 unit ≈ 2 cm on a size M jersey.
 *
 * v2 designs (one shared model, before styles had their own models) are still
 * read from old orders and converted when opened (see migrate-design.ts).
 *
 * Keep piece, style and font keys in sync with lakoh-sport-backend/src/utils/custom-jersey.ts.
 */

export const DESIGN_VERSION = 3;

// Bahagian corak jersi yang boleh diwarnakan dan dihias.
export const JERSEY_PIECES = [
  "FRONT",
  "BACK",
  "SLEEVE_LEFT",
  "SLEEVE_RIGHT",
  "SIDE_LEFT",
  "SIDE_RIGHT",
  "COLLAR",
  "PLACKET",
  "CUFF_LEFT",
  "CUFF_RIGHT",
  "WAIST",
] as const;
export type JerseyPiece = (typeof JERSEY_PIECES)[number];

export const PIECE_LABELS: Record<JerseyPiece, string> = {
  FRONT: "Front",
  BACK: "Back",
  SLEEVE_LEFT: "Left sleeve",
  SLEEVE_RIGHT: "Right sleeve",
  SIDE_LEFT: "Left side panel",
  SIDE_RIGHT: "Right side panel",
  COLLAR: "Collar",
  PLACKET: "Placket",
  CUFF_LEFT: "Left cuff",
  CUFF_RIGHT: "Right cuff",
  WAIST: "Waist",
};

/** Pieces that face the viewer from the front / back of the shirt (for the 3D camera). */
export const PIECE_SIDE: Record<JerseyPiece, "front" | "back"> = {
  FRONT: "front",
  BACK: "back",
  SLEEVE_LEFT: "front",
  SLEEVE_RIGHT: "front",
  SIDE_LEFT: "front",
  SIDE_RIGHT: "front",
  COLLAR: "front",
  PLACKET: "front",
  CUFF_LEFT: "front",
  CUFF_RIGHT: "front",
  WAIST: "front",
};

// Fon untuk nama dan nombor pemain.
export const LETTERING_FONTS = [
  "VARSITY",
  "BEBAS",
  "ANTON",
  "RUSSO",
  "BLACK_OPS",
  "TEKO",
  "ARIAL_BLACK",
] as const;
export type LetteringFont = (typeof LETTERING_FONTS)[number];

export const LETTERING_FONT_LABELS: Record<LetteringFont, string> = {
  VARSITY: "Varsity",
  BEBAS: "Bebas",
  ANTON: "Anton",
  RUSSO: "Russo",
  BLACK_OPS: "Stencil",
  TEKO: "Teko",
  ARIAL_BLACK: "Classic",
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// Gaya kolar dan lengan.
export const COLLAR_STYLES = ["ROUND", "RETRO", "BUTTON"] as const;
export type CollarStyle = (typeof COLLAR_STYLES)[number];
export const SLEEVE_STYLES = ["SHORT", "SLEEVELESS"] as const;
export type SleeveStyle = (typeof SLEEVE_STYLES)[number];
export type JerseyStyle = { collar: CollarStyle; sleeves: SleeveStyle };

export const COLLAR_LABELS: Record<CollarStyle, string> = {
  ROUND: "Round neck",
  RETRO: "Retro V collar",
  BUTTON: "Button collar (polo)",
};
export const SLEEVE_LABELS: Record<SleeveStyle, string> = {
  SHORT: "Short sleeve",
  SLEEVELESS: "Sleeveless",
};

export const DEFAULT_STYLE: JerseyStyle = { collar: "ROUND", sleeves: "SHORT" };

/** Only the round-neck jersey comes sleeveless. */
export function sleevelessAllowed(collar: CollarStyle) {
  return collar === "ROUND";
}

/** The design's style; older designs without one are round neck, short sleeve. */
// Baca gaya jersi dari reka bentuk (dengan nilai lalai).
export function designStyle(design: { style?: Partial<JerseyStyle> | null }): JerseyStyle {
  const collar = design.style?.collar ?? "ROUND";
  const sleeves = design.style?.sleeves === "SLEEVELESS" && sleevelessAllowed(collar) ? "SLEEVELESS" : "SHORT";
  return { collar, sleeves };
}

/** Pattern pieces of each style's model (in sheet order). */
export const STYLE_PIECES: Record<CollarStyle, readonly JerseyPiece[]> = {
  ROUND: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "SIDE_LEFT", "SIDE_RIGHT", "COLLAR"],
  BUTTON: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "COLLAR", "PLACKET"],
  RETRO: ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "COLLAR", "CUFF_LEFT", "CUFF_RIGHT", "WAIST"],
};

export function stylePieces(style: JerseyStyle): readonly JerseyPiece[] {
  return STYLE_PIECES[style.collar];
}

/** Label of a piece for a style (sleeveless jerseys keep only the shoulder of each sleeve). */
export function pieceLabel(piece: JerseyPiece, style?: JerseyStyle) {
  if (style?.sleeves === "SLEEVELESS" && piece === "SLEEVE_LEFT") return "Left shoulder";
  if (style?.sleeves === "SLEEVELESS" && piece === "SLEEVE_RIGHT") return "Right shoulder";
  return PIECE_LABELS[piece];
}

export function styleLabel(style: JerseyStyle) {
  return style.sleeves === "SLEEVELESS" ? `${COLLAR_LABELS[style.collar]} · Sleeveless` : COLLAR_LABELS[style.collar];
}

export const MAX_DESIGN_LAYERS = 30;

/** Centimetres per template unit, for a standard size M jersey. */
export const CM_PER_UNIT = 2;

// ---------------------------------------------------------------------------
// Design
// ---------------------------------------------------------------------------

// Satu lapisan gambar/logo pada jersi.
export type ImageLayer = {
  id: string;
  kind: "image";
  piece: JerseyPiece;
  uploadId: number;
  fileUrl: string;
  originalName: string;
  /** Pixel size of the uploaded file. */
  pixelWidth: number;
  pixelHeight: number;
  /** Centre, size and rotation (degrees) in template units. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  /**
   * Images sharing a link id are one design applied to matching parts (front &
   * back, left & right): moving, resizing, replacing or deleting one changes all.
   */
  linkId?: string;
};

// Satu lapisan tulisan (nama atau nombor pemain).
export type LetteringLayer = {
  id: string;
  kind: "name" | "number";
  piece: "FRONT" | "BACK";
  x: number;
  y: number;
  /** Letter height in template units. */
  size: number;
  rotation: number;
};

export type DesignLayer = ImageLayer | LetteringLayer;

export type LetteringStyle = {
  font: LetteringFont;
  color: string;
  outline: string | null;
};

/** Player name and number each have their own style. */
export type Lettering = { name: LetteringStyle; number: LetteringStyle };

type DesignBody = {
  /** Colour of each piece (pieces without one use the front colour). */
  colors: Partial<Record<JerseyPiece, string>>;
  /** Bottom to top (lettering is always printed on top of images). */
  layers: DesignLayer[];
  /** false = plain jerseys without player names and numbers (missing = with). */
  printNames?: boolean;
  /** The customer's extra requirements for our team (deadline, special requests...). */
  notes?: string;
  /** Fabric code (see /api/jersey-fabrics). Missing on older designs. */
  fabric?: string;
};

export type JerseyDesign = DesignBody & {
  version: 3;
  style: JerseyStyle;
  lettering: Lettering;
};

/** Saved before every style had its own model; positions are on the old shared template. */
export type LegacyJerseyDesign = DesignBody & {
  version: 2;
  style?: Partial<JerseyStyle>;
  /** One style for name and number. */
  lettering: LetteringStyle | Lettering;
};

/** Any template-based design (current or legacy). */
export type TemplateDesign = JerseyDesign | LegacyJerseyDesign;

/** Name and number styles (older designs used one style for both). */
export function splitLettering(lettering: LetteringStyle | Lettering): Lettering {
  return "name" in lettering ? lettering : { name: { ...lettering }, number: { ...lettering } };
}

export function letteringStyle(design: { lettering: LetteringStyle | Lettering }, kind: "name" | "number"): LetteringStyle {
  return splitLettering(design.lettering)[kind];
}

/** Layers in print order: images (in their order), then names and numbers on top. */
// Susun lapisan mengikut urutan cetakan.
export function printOrder(layers: DesignLayer[]): DesignLayer[] {
  return [...layers.filter((layer) => layer.kind === "image"), ...layers.filter((layer) => layer.kind !== "image")];
}

/** The part on the other side that a design can be shared with. */
export const MATCHING_PIECE: Partial<Record<JerseyPiece, JerseyPiece>> = {
  FRONT: "BACK",
  BACK: "FRONT",
  SLEEVE_LEFT: "SLEEVE_RIGHT",
  SLEEVE_RIGHT: "SLEEVE_LEFT",
  SIDE_LEFT: "SIDE_RIGHT",
  SIDE_RIGHT: "SIDE_LEFT",
  CUFF_LEFT: "CUFF_RIGHT",
  CUFF_RIGHT: "CUFF_LEFT",
};

export const DESIGN_NOTES_MAX = 1000;

/** True unless the customer chose jerseys without names and numbers. */
export function printsNames(design: { printNames?: boolean }) {
  return design.printNames !== false;
}

/**
 * Trim parts coloured together: the collar and the waist band each have their
 * own colour, and both cuffs always share one.
 */
export const TRIM_COLOR_GROUPS: readonly { key: string; label: string; pieces: readonly JerseyPiece[] }[] = [
  { key: "collar", label: "Collar", pieces: ["COLLAR"] },
  { key: "cuffs", label: "Cuffs (left & right)", pieces: ["CUFF_LEFT", "CUFF_RIGHT"] },
  { key: "waist", label: "Waist band", pieces: ["WAIST"] },
];

/** Pieces that always take the same colour as this one (itself, or both cuffs). */
export function colorGroupOf(piece: JerseyPiece): readonly JerseyPiece[] {
  return TRIM_COLOR_GROUPS.find((group) => group.pieces.includes(piece))?.pieces ?? [piece];
}

export function pieceColor(design: Pick<DesignBody, "colors">, piece: JerseyPiece) {
  return design.colors[piece] ?? design.colors.FRONT ?? "#F5F5F5";
}

export function newLayerId() {
  return Math.random().toString(36).slice(2, 10);
}

/** Request body for a design (the server adds the file details itself). */
// Sediakan reka bentuk dalam format yang dihantar ke backend.
export function designForRequest(design: JerseyDesign) {
  const pieces = stylePieces(design.style);
  const { notes, printNames, ...rest } = design;
  const cleanNotes = notes?.trim().slice(0, DESIGN_NOTES_MAX);
  return {
    ...rest,
    ...(printNames === false ? { printNames: false } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    lettering: splitLettering(design.lettering),
    colors: Object.fromEntries(pieces.map((piece) => [piece, pieceColor(design, piece)])),
    layers: design.layers.map((layer) =>
      layer.kind === "image"
        ? {
            id: layer.id,
            kind: layer.kind,
            piece: layer.piece,
            uploadId: layer.uploadId,
            x: layer.x,
            y: layer.y,
            w: layer.w,
            h: layer.h,
            rotation: layer.rotation,
            ...(layer.linkId ? { linkId: layer.linkId } : {}),
          }
        : layer
    ),
  };
}

/** A template-based design (v2 or v3), as opposed to the oldest fixed-zone designs. */
export function isTemplateDesign(value: unknown): value is TemplateDesign {
  const version = typeof value === "object" && value !== null ? (value as { version?: unknown }).version : null;
  return version === 2 || version === 3;
}

export function isCurrentDesign(value: unknown): value is JerseyDesign {
  return typeof value === "object" && value !== null && (value as { version?: unknown }).version === DESIGN_VERSION;
}

export function imageCount(design: Pick<DesignBody, "layers">) {
  return design.layers.filter((layer) => layer.kind === "image").length;
}
