// JERSI TANPA LENGAN: potong lengan dari model 3D dan tambah jalur lubang lengan.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { JerseyPiece } from "@/lib/jersey-design";

/**
 * Sleeveless version of the round-neck jersey: each (raglan) sleeve is cut off
 * at the shoulder, keeping a shoulder strap, and the armhole gets a binding.
 * The cut sleeve keeps its UVs, so the template shows the shoulder shape.
 *
 * Model units: 38 tall, facing +z, wearer's left = +x.
 */

/** Sleeves are cut at this distance from the centre line. */
const SHOULDER_CUT_X = 9.1;
const BINDING_RADIUS = 0.22;

type Part = { piece: JerseyPiece; geometry: THREE.BufferGeometry };

type Vertex = { p: THREE.Vector3; n: THREE.Vector3; uv: THREE.Vector2 };

/** Keep the part of a convex polygon where h(p) <= 0. */
function clip(polygon: Vertex[], h: (p: THREE.Vector3) => number): Vertex[] {
  const out: Vertex[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const ha = h(a.p), hb = h(b.p);
    if (ha <= 0) out.push(a);
    if ((ha <= 0) !== (hb <= 0)) {
      const t = ha / (ha - hb);
      out.push({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), uv: a.uv.clone().lerp(b.uv, t) });
    }
  }
  return out;
}

function cutSleeve(geometry: THREE.BufferGeometry, side: 1 | -1) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  const ids = geometry.getIndex()!.array;
  const h = (p: THREE.Vector3) => side * p.x - SHOULDER_CUT_X; // > 0 = arm side (removed)

  const positions = Array.from(position.array as ArrayLike<number>);
  const normals = Array.from(normal.array as ArrayLike<number>);
  const uvs = Array.from(uv.array as ArrayLike<number>);
  const index: number[] = [];
  const vertex = (i: number): Vertex => ({
    p: new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i)),
    n: new THREE.Vector3(normal.getX(i), normal.getY(i), normal.getZ(i)),
    uv: new THREE.Vector2(uv.getX(i), uv.getY(i)),
  });
  const add = (v: Vertex) => {
    positions.push(v.p.x, v.p.y, v.p.z);
    normals.push(v.n.x, v.n.y, v.n.z);
    uvs.push(v.uv.x, v.uv.y);
    return positions.length / 3 - 1;
  };

  for (let t = 0; t < ids.length; t += 3) {
    const tri = [ids[t], ids[t + 1], ids[t + 2]];
    const values = tri.map((i) => side * position.getX(i) - SHOULDER_CUT_X);
    if (values.every((value) => value <= 0)) index.push(...tri);
    else if (values.some((value) => value < 0)) {
      const kept = clip(tri.map(vertex), h);
      for (let k = 1; k + 1 < kept.length; k++) index.push(add(kept[0]), add(kept[k]), add(kept[k + 1]));
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  result.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  result.setIndex(index);
  return result;
}

/** Points along the open edges around each armhole (all pieces together). */
function armholePoints(parts: Part[]) {
  const key = (x: number, y: number, z: number) => `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`;
  const edges = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; uses: number }>();
  for (const { geometry } of parts) {
    const position = geometry.getAttribute("position");
    const ids = geometry.getIndex()!.array;
    for (let t = 0; t < ids.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = ids[t + k], j = ids[t + ((k + 1) % 3)];
        const ka = key(position.getX(i), position.getY(i), position.getZ(i));
        const kb = key(position.getX(j), position.getY(j), position.getZ(j));
        if (ka === kb) continue;
        const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const edge = edges.get(id);
        if (edge) edge.uses++;
        else
          edges.set(id, {
            a: new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i)),
            b: new THREE.Vector3(position.getX(j), position.getY(j), position.getZ(j)),
            uses: 1,
          });
      }
    }
  }
  const sides: Record<"left" | "right", THREE.Vector3[]> = { left: [], right: [] };
  for (const { a, b, uses } of edges.values()) {
    if (uses !== 1) continue;
    const mid = a.clone().add(b).multiplyScalar(0.5);
    // Armhole region: away from the neck, above the hem, below the shoulder top.
    if (Math.abs(mid.x) < 6.5 || mid.y < 15 || mid.y > 37) continue;
    sides[mid.x > 0 ? "left" : "right"].push(mid);
  }
  return sides;
}

/** Closed tube through a ring of points (ordered by angle around their centre). */
function bindingTube(points: THREE.Vector3[]) {
  if (points.length < 12) return null;
  const center = points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(1 / points.length);
  // The armhole faces sideways: order the points by angle in the y/z plane.
  const BINS = 56;
  const bins = Array.from({ length: BINS }, () => ({ sum: new THREE.Vector3(), count: 0 }));
  for (const point of points) {
    const angle = Math.atan2(point.y - center.y, point.z - center.z);
    const bin = Math.min(BINS - 1, Math.floor(((angle + Math.PI) / (2 * Math.PI)) * BINS));
    bins[bin].sum.add(point);
    bins[bin].count++;
  }
  const loop = bins.filter((bin) => bin.count).map((bin) => bin.sum.multiplyScalar(1 / bin.count));
  if (loop.length < 8) return null;
  const curve = new THREE.CatmullRomCurve3(loop, true, "centripetal");
  return new THREE.TubeGeometry(curve, 180, BINDING_RADIUS, 10, true);
}

// Bina versi tanpa lengan.
export function buildSleeveless(parts: Part[]): { parts: Part[]; binding: THREE.BufferGeometry | null } {
  const cut = parts
    .filter(({ piece }) => !piece.startsWith("CUFF_"))
    .map((part) =>
      part.piece === "SLEEVE_LEFT"
        ? { ...part, geometry: cutSleeve(part.geometry, 1) }
        : part.piece === "SLEEVE_RIGHT"
          ? { ...part, geometry: cutSleeve(part.geometry, -1) }
          : part
    );
  const { left, right } = armholePoints(cut);
  const tubes = [bindingTube(left), bindingTube(right)].filter((tube): tube is THREE.TubeGeometry => tube !== null);
  return { parts: cut, binding: tubes.length ? mergeGeometries(tubes) : null };
}
