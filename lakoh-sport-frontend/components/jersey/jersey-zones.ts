// ZON JERSI pada model 3D (format lama): kenal pasti bahagian depan, belakang, lengan
// dan kira kedudukan logo pada permukaan 3D.
import * as THREE from "three";
import type { CustomJerseyZone } from "@/lib/custom-jersey";

/**
 * Print zones from the first jersey model (jersey-base-fixed.glb, since removed;
 * the numbers are still used by lib/jersey-print-spec.ts), in the mesh's own
 * (unscaled) coordinates. The model faces +z, is ~34 units wide and ~39 tall
 * (y = 0 at the hem). The wearer's left is +x.
 *
 * The model is built from separate sewn pattern pieces (front, back, two sleeves,
 * collar, cuffs, hem), each with an outer and inner layer sharing the same UVs.
 * Prints are limited to their own piece, so nothing bleeds across a seam:
 *
 *  - Panel zones (full designs) are mapped straight onto a piece's flat UV
 *    pattern, edge to edge — like sublimation printing on the cut fabric.
 *  - Spot zones (logos, sponsors, name, number) are projected onto the surface
 *    from a box (like a Photoshop mockup's smart object). We cast a ray from
 *    `origin` along `direction` to find the real surface, then project there with a
 *    box of width × height × depth. `travel` = how far the offset sliders move it.
 */

export const PIECE = { TRIM: 0, FRONT: 1, BACK: 2, SLEEVE_LEFT: 3, SLEEVE_RIGHT: 4 } as const;
export type PieceId = (typeof PIECE)[keyof typeof PIECE];
type PanelPiece = Exclude<PieceId, typeof PIECE.TRIM>;

export type ZoneSpec = {
  piece: PieceId;
  origin: [number, number, number];
  direction: [number, number, number];
  rotation: [number, number, number];
  width: number;
  height: number;
  depth: number;
  travel: [number, number];
};

const FRONT: ZoneSpec["direction"] = [0, 0, -1];
const BACK: ZoneSpec["direction"] = [0, 0, 1];
const FACE_FRONT: ZoneSpec["rotation"] = [0, 0, 0];
const FACE_BACK: ZoneSpec["rotation"] = [0, Math.PI, 0];

type SpotZone = Exclude<CustomJerseyZone, PanelZone> | "NAME" | "NUMBER";

export const ZONE_SPECS: Record<SpotZone, ZoneSpec> = {
  FRONT_CENTER: { piece: PIECE.FRONT, origin: [0, 19.5, 40], direction: FRONT, rotation: FACE_FRONT, width: 12, height: 8, depth: 10, travel: [4, 6] },
  CHEST_LEFT: { piece: PIECE.FRONT, origin: [5.2, 27.5, 40], direction: FRONT, rotation: FACE_FRONT, width: 4.5, height: 4.5, depth: 6, travel: [1.5, 2] },
  CHEST_RIGHT: { piece: PIECE.FRONT, origin: [-5.2, 27.5, 40], direction: FRONT, rotation: FACE_FRONT, width: 4.5, height: 4.5, depth: 6, travel: [1.5, 2] },
  BACK_TOP: { piece: PIECE.BACK, origin: [0, 33, -40], direction: BACK, rotation: FACE_BACK, width: 11, height: 3.2, depth: 8, travel: [3, 1.2] },
  SLEEVE_LEFT: { piece: PIECE.SLEEVE_LEFT, origin: [40, 27, -0.5], direction: [-1, 0, 0], rotation: [0, Math.PI / 2, 0], width: 3.8, height: 3.8, depth: 4, travel: [1.2, 1.5] },
  SLEEVE_RIGHT: { piece: PIECE.SLEEVE_RIGHT, origin: [-40, 27, -0.5], direction: [1, 0, 0], rotation: [0, -Math.PI / 2, 0], width: 3.8, height: 3.8, depth: 4, travel: [1.2, 1.5] },
  NAME: { piece: PIECE.BACK, origin: [0, 28.3, -40], direction: BACK, rotation: FACE_BACK, width: 12, height: 3, depth: 8, travel: [0, 0] },
  NUMBER: { piece: PIECE.BACK, origin: [0, 19.5, -40], direction: BACK, rotation: FACE_BACK, width: 10, height: 10, depth: 8, travel: [0, 0] },
};

/** Full-design zones and the pattern pieces they fill. */
export const PANEL_ZONES = {
  FRONT_FULL: [PIECE.FRONT],
  BACK_FULL: [PIECE.BACK],
  SLEEVES_FULL: [PIECE.SLEEVE_LEFT, PIECE.SLEEVE_RIGHT],
} as const satisfies Partial<Record<CustomJerseyZone, readonly PanelPiece[]>>;
export type PanelZone = keyof typeof PANEL_ZONES;

export function isPanelZone(zone: CustomJerseyZone): zone is PanelZone {
  return zone in PANEL_ZONES;
}

/** A piece's UV rectangle and its real-world width/height ratio. */
export type PieceRect = { u0: number; v0: number; u1: number; v1: number; aspect: number };

export type PieceInfo = {
  /** Piece id per vertex (PIECE.*), for the `piece` attribute. */
  pieces: Float32Array;
  /**
   * 1 for the outer fabric layer, 0 for the inner layer. Both layers share the
   * same UVs, so only the outer one may write the print (otherwise the inner
   * layer, drawn later, would overwrite logos with the plain full design).
   */
  outer: Float32Array;
  rects: Partial<Record<PanelPiece, PieceRect>>;
};

/**
 * Split the mesh into its sewn pattern pieces (connected triangles) and classify
 * them. In this model every piece's UVs run upright: u across, v up, and no piece
 * is mirrored when seen from outside, so a rect maps straight onto an image.
 */
// Analisis geometri model untuk mengenal pasti setiap bahagian jersi.
export function analyzePieces(geometry: THREE.BufferGeometry): PieceInfo {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const normal = geometry.getAttribute("normal");
  const index = geometry.getIndex();
  const count = position.count;

  // Union-find over triangle connectivity.
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x: number) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const triangles = index ? index.count : count;
  for (let t = 0; t < triangles; t += 3) {
    const a = index ? index.getX(t) : t;
    const b = index ? index.getX(t + 1) : t + 1;
    const c = index ? index.getX(t + 2) : t + 2;
    const root = find(a);
    parent[find(b)] = root;
    parent[find(c)] = root;
  }

  type Stats = { n: number; sx: number; sz: number; nx: number; nz: number; min: THREE.Vector3; max: THREE.Vector3; u0: number; v0: number; u1: number; v1: number };
  const stats = new Map<number, Stats>();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    let s = stats.get(root);
    if (!s) {
      s = { n: 0, sx: 0, sz: 0, nx: 0, nz: 0, min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), u0: Infinity, v0: Infinity, u1: -Infinity, v1: -Infinity };
      stats.set(root, s);
    }
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    s.n++;
    s.sx += x;
    s.sz += z;
    if (normal) {
      s.nx += normal.getX(i);
      s.nz += normal.getZ(i);
    }
    s.min.min(new THREE.Vector3(x, y, z));
    s.max.max(new THREE.Vector3(x, y, z));
    s.u0 = Math.min(s.u0, uv.getX(i));
    s.u1 = Math.max(s.u1, uv.getX(i));
    s.v0 = Math.min(s.v0, uv.getY(i));
    s.v1 = Math.max(s.v1, uv.getY(i));
  }

  const pieceOf = new Map<number, PieceId>();
  const outerOf = new Map<number, boolean>();
  for (const [root, s] of stats) {
    const meanX = s.sx / s.n;
    const meanZ = s.sz / s.n;
    const height = s.max.y - s.min.y;
    let piece: PieceId = PIECE.TRIM; // collar, cuffs, hem bands keep the base colour
    if (Math.abs(meanX) > 6 && height > 8) piece = meanX > 0 ? PIECE.SLEEVE_LEFT : PIECE.SLEEVE_RIGHT;
    else if (height > 25) piece = meanZ > -1.5 ? PIECE.FRONT : PIECE.BACK;
    pieceOf.set(root, piece);

    // The outer layer's normals point away from the body.
    const isOuter =
      piece === PIECE.FRONT ? s.nz > 0
      : piece === PIECE.BACK ? s.nz < 0
      : piece === PIECE.SLEEVE_LEFT ? s.nx > 0
      : piece === PIECE.SLEEVE_RIGHT ? s.nx < 0
      : true; // trims are never printed on
    outerOf.set(root, isOuter);
  }

  const pieces = new Float32Array(count);
  const outer = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const root = find(i);
    pieces[i] = pieceOf.get(root)!;
    outer[i] = outerOf.get(root) ? 1 : 0;
  }

  // UV rect per piece, plus its physical aspect so images keep their proportions.
  const rects: PieceInfo["rects"] = {};
  const front = [...stats].find(([root]) => pieceOf.get(root) === PIECE.FRONT)?.[1];
  const unitsPerU = front ? (front.max.x - front.min.x) / (front.u1 - front.u0) : 60;
  const unitsPerV = front ? (front.max.y - front.min.y) / (front.v1 - front.v0) : 60;
  for (const [root, s] of stats) {
    const piece = pieceOf.get(root)!;
    if (piece === PIECE.TRIM || rects[piece]) continue;
    rects[piece] = {
      u0: s.u0, v0: s.v0, u1: s.u1, v1: s.v1,
      aspect: ((s.u1 - s.u0) * unitsPerU) / Math.max(1e-6, (s.v1 - s.v0) * unitsPerV),
    };
  }

  return { pieces, outer, rects };
}

/**
 * Find the surface point for a spot zone, shifted by the offset sliders.
 * Returns null if the ray misses the shirt.
 */
// Cari titik pada permukaan jersi bagi satu zon.
export function zoneSurfacePoint(
  target: THREE.Mesh,
  spec: ZoneSpec,
  offsetX = 0,
  offsetY = 0
): THREE.Vector3 | null {
  const euler = new THREE.Euler(...spec.rotation);
  // The image's own right/up directions on the shirt.
  const right = new THREE.Vector3(1, 0, 0).applyEuler(euler);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(euler);

  const origin = new THREE.Vector3(...spec.origin)
    .addScaledVector(right, offsetX * spec.travel[0])
    .addScaledVector(up, offsetY * spec.travel[1]);

  const raycaster = new THREE.Raycaster(origin, new THREE.Vector3(...spec.direction).normalize());
  const hit = raycaster.intersectObject(target, false)[0];
  return hit ? hit.point.clone() : null;
}

/** Fit an image inside a spot zone (whole logo visible), then apply the size slider. */
export function zoneDecalScale(spec: ZoneSpec, imageAspect: number, scale = 1): [number, number, number] {
  const zoneAspect = spec.width / spec.height;
  const width = imageAspect >= zoneAspect ? spec.width : spec.height * imageAspect;
  const height = imageAspect >= zoneAspect ? spec.width / imageAspect : spec.height;
  return [width * scale, height * scale, spec.depth];
}

/**
 * Image transform for a panel: fill the piece (cover) keeping the image's
 * proportions, then apply size and offset sliders. Returns (scaleX, scaleY, offX, offY)
 * for: imageUv = (pieceUv - 0.5) * scale + 0.5 + offset.
 */
export function panelImageTransform(
  rect: PieceRect,
  imageAspect: number,
  size = 1,
  offsetX = 0,
  offsetY = 0
): [number, number, number, number] {
  const sx = imageAspect > rect.aspect ? rect.aspect / imageAspect : 1;
  const sy = imageAspect > rect.aspect ? 1 : imageAspect / rect.aspect;
  // Moving the slider right moves the print right, so sample further left.
  return [sx / size, sy / size, -offsetX * 0.35, -offsetY * 0.35];
}

/**
 * Inverse projection matrix for a spot decal: turns a shirt-surface point into
 * the decal's unit box (-0.5..0.5 on each axis). Used by the bake shader.
 */
export function decalInverseMatrix(
  position: THREE.Vector3,
  spec: ZoneSpec,
  size: [number, number, number]
): THREE.Matrix4 {
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(...spec.rotation));
  return new THREE.Matrix4()
    .compose(position, quaternion, new THREE.Vector3(...size))
    .invert();
}

/** A plain mesh (identity transform, double-sided) used only for ray hits. */
export function createRaycastTarget(geometry: THREE.BufferGeometry): THREE.Mesh {
  const target = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  target.updateMatrixWorld(true);
  return target;
}
