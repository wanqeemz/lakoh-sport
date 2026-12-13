// LAPISAN BERPAUT: logo yang sama pada lengan kiri dan kanan bergerak bersama.
import { MATCHING_PIECE, newLayerId, type ImageLayer, type JerseyDesign, type JerseyPiece } from "@/lib/jersey-design";
import type { JerseyTemplate } from "./jersey-template";

/**
 * One design applied to matching parts ("Set as default"): images with the same
 * linkId are copies of one another on front & back or left & right. They are
 * kept in step: moving, resizing, rotating or replacing one updates the others;
 * deleting one deletes them all. Left/right copies are mirrored in position so
 * both sides look the same when worn.
 */

const MIRRORED: ReadonlySet<JerseyPiece> = new Set(["SLEEVE_LEFT", "SLEEVE_RIGHT", "SIDE_LEFT", "SIDE_RIGHT", "CUFF_LEFT", "CUFF_RIGHT"]);

/** The matching part of a piece, if this jersey has it. */
export function matchingPiece(template: JerseyTemplate, piece: JerseyPiece): JerseyPiece | null {
  const match = MATCHING_PIECE[piece];
  return match && template.pieces[match] ? match : null;
}

/** The same image placed on another piece, at the same spot relative to the piece. */
export function placeOnPiece(layer: ImageLayer, template: JerseyTemplate, target: JerseyPiece): ImageLayer {
  const from = template.pieces[layer.piece]?.bbox;
  const to = template.pieces[target]?.bbox;
  if (!from || !to) return { ...layer, piece: target };
  const [fw, fh, tw, th] = [from.x1 - from.x0, from.y1 - from.y0, to.x1 - to.x0, to.y1 - to.y0];
  const mirror = MIRRORED.has(layer.piece) && MIRRORED.has(target) && layer.piece !== target;
  let rx = (layer.x - from.x0) / fw;
  if (mirror) rx = 1 - rx;
  const ry = (layer.y - from.y0) / fh;
  const k = Math.sqrt((tw / fw) * (th / fh));
  return {
    ...layer,
    piece: target,
    x: to.x0 + rx * tw,
    y: to.y0 + ry * th,
    w: layer.w * k,
    h: layer.h * k,
    rotation: mirror ? -layer.rotation : layer.rotation,
  };
}

/** A linked copy of `layer` on its matching piece (and the link id to put on `layer`). */
export function linkedCopy(layer: ImageLayer, template: JerseyTemplate): { linkId: string; copy: ImageLayer } | null {
  const match = matchingPiece(template, layer.piece);
  if (!match) return null;
  const linkId = layer.linkId ?? newLayerId();
  return { linkId, copy: { ...placeOnPiece(layer, template, match), id: newLayerId(), linkId } };
}

export function linkedSiblings(design: JerseyDesign, layer: ImageLayer): ImageLayer[] {
  if (!layer.linkId) return [];
  return design.layers.filter((item): item is ImageLayer => item.kind === "image" && item.linkId === layer.linkId && item.id !== layer.id);
}

const changed = (a: ImageLayer, b: ImageLayer) =>
  a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h || a.rotation !== b.rotation || a.uploadId !== b.uploadId;

/** Bring linked copies in line with whatever changed between `prev` and `next` (same template). */
// Selaraskan semua lapisan berpaut selepas satu lapisan diubah.
export function syncLinks(prev: JerseyDesign, next: JerseyDesign, template: JerseyTemplate): JerseyDesign {
  if (!next.layers.some((layer) => layer.kind === "image" && layer.linkId)) return next;
  const before = new Map(prev.layers.map((layer) => [layer.id, layer]));
  const nextIds = new Set(next.layers.map((layer) => layer.id));

  // Deleting one copy deletes the whole linked design.
  const deletedLinks = new Set(
    prev.layers.filter((layer) => layer.kind === "image" && layer.linkId && !nextIds.has(layer.id)).map((layer) => (layer as ImageLayer).linkId!)
  );

  // The copy that was changed leads its group.
  const leaders = new Map<string, ImageLayer>();
  for (const layer of next.layers) {
    if (layer.kind !== "image" || !layer.linkId || leaders.has(layer.linkId)) continue;
    const old = before.get(layer.id);
    if (old?.kind === "image" && changed(old, layer)) leaders.set(layer.linkId, layer);
  }
  if (!deletedLinks.size && !leaders.size) return next;

  const layers = next.layers
    .filter((layer) => !(layer.kind === "image" && layer.linkId && deletedLinks.has(layer.linkId)))
    .map((layer) => {
      if (layer.kind !== "image" || !layer.linkId) return layer;
      const leader = leaders.get(layer.linkId);
      if (!leader || leader.id === layer.id) return layer;
      return {
        ...placeOnPiece(leader, template, layer.piece),
        id: layer.id,
        linkId: layer.linkId,
      };
    });
  return { ...next, layers };
}
