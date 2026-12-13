// SKRIP ALAT (dijalankan manual): sediakan fail model 3D jersi yang bersih untuk designer.
// Turn the uploaded jersey models into clean "jersey assets" for the designer:
//   - world transforms baked in, normalised to 38 units tall (≈ 2 cm per unit), facing +z
//   - shirt split into named pattern pieces (FRONT, BACK, SLEEVE_LEFT, …), outer layer only
//   - every piece's UVs re-laid out on a fresh sheet: upright, not mirrored, true fabric scale
//   - buttons kept as their own mesh; labels and original textures dropped
//   - meshopt compressed
// Usage: node build-assets.mjs <in.glb> <out.glb> <ROUND|BUTTON|RETRO>
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, simplify, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { TARGET_HEIGHT, normaliser, worldPrimitives } from "./islands.mjs";

const [input, output, style] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const source = await io.read(input);

// ---------------------------------------------------------------------------
// 1. Triangle soup per role (shirt / buttons), normalised world space
// ---------------------------------------------------------------------------
const prims = worldPrimitives(source);
const isShirt = (p) => !/label|button/i.test(p.name);
const isButton = (p) => /button/i.test(p.name);
const isInside = (p) => /inside/i.test(p.name);
const norm = normaliser(prims.filter((p) => isShirt(p) || isButton(p)));

function soup(list) {
  const P = [], N = [], U = [];
  for (const p of list) {
    const m = p.node.getWorldMatrix();
    const idx = p.prim.getIndices().getArray();
    const nAttr = p.prim.getAttribute("NORMAL"), uAttr = p.prim.getAttribute("TEXCOORD_0");
    const n = [0, 0, 0], u = [0, 0];
    for (let t = 0; t < idx.length; t++) {
      const i = idx[t];
      P.push(...norm.apply(p.world[3 * i], p.world[3 * i + 1], p.world[3 * i + 2]));
      nAttr.getElement(i, n);
      // Normals: rotate by the world matrix (no non-uniform scale in these files).
      const nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
      const ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
      const nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
      const l = Math.hypot(nx, ny, nz) || 1;
      N.push(nx / l, ny / l, nz / l);
      if (uAttr) uAttr.getElement(i, u);
      U.push(u[0], u[1]);
    }
  }
  return { P, N, U };
}

// Weld by position + UV so pieces split across primitives join up again.
function weldSoup({ P, N, U }) {
  const key = (i) => `${P[3 * i].toFixed(4)},${P[3 * i + 1].toFixed(4)},${P[3 * i + 2].toFixed(4)},${U[2 * i].toFixed(5)},${U[2 * i + 1].toFixed(5)}`;
  const map = new Map();
  const pos = [], nor = [], uv = [], index = [];
  for (let i = 0; i < P.length / 3; i++) {
    const k = key(i);
    let v = map.get(k);
    if (v === undefined) {
      v = pos.length / 3;
      map.set(k, v);
      pos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
      nor.push(N[3 * i], N[3 * i + 1], N[3 * i + 2]);
      uv.push(U[2 * i], U[2 * i + 1]);
    }
    index.push(v);
  }
  // Drop degenerate triangles.
  const clean = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if (a === b || b === c || a === c) continue;
    clean.push(a, b, c);
  }
  return { pos, nor, uv, index: clean };
}

const shirt = weldSoup(soup(prims.filter((p) => isShirt(p) && !isInside(p))));
const buttons = prims.some(isButton) ? weldSoup(soup(prims.filter(isButton))) : null;

// ---------------------------------------------------------------------------
// 2. Islands (connected components) and their measurements
// ---------------------------------------------------------------------------
function islandsOf(mesh) {
  const n = mesh.pos.length / 3;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < mesh.index.length; t += 3) {
    const r = find(mesh.index[t]);
    parent[find(mesh.index[t + 1])] = r;
    parent[find(mesh.index[t + 2])] = r;
  }
  const groups = new Map();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const r = find(mesh.index[t]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(t);
  }
  return [...groups.values()].map((tris) => {
    const verts = [...new Set(tris.flatMap((t) => [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]]))];
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], c = [0, 0, 0];
    let r = 0;
    for (const i of verts) {
      for (let a = 0; a < 3; a++) {
        const v = mesh.pos[3 * i + a];
        min[a] = Math.min(min[a], v); max[a] = Math.max(max[a], v); c[a] += v;
      }
      r += Math.hypot(mesh.pos[3 * i], mesh.pos[3 * i + 2]);
    }
    let area = 0;
    for (const t of tris) area += triArea3(mesh, t);
    return { tris, verts, min, max, c: c.map((v) => v / verts.length), r: r / verts.length, area };
  });
}

function triArea3(mesh, t) {
  const [a, b, c] = [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]];
  const e1 = [0, 1, 2].map((k) => mesh.pos[3 * b + k] - mesh.pos[3 * a + k]);
  const e2 = [0, 1, 2].map((k) => mesh.pos[3 * c + k] - mesh.pos[3 * a + k]);
  return Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
}

// ---------------------------------------------------------------------------
// 3. Classify islands into pattern pieces
// ---------------------------------------------------------------------------
function classify(is) {
  const [w, h] = [is.max[0] - is.min[0], is.max[1] - is.min[1]];
  const side = is.c[0] > 0 ? "LEFT" : "RIGHT"; // the model faces +z: wearer's left is +x
  if (is.area < 0.6) return "DROP"; // stitches, button-hole patches, slivers
  if (is.max[1] < 4.5 && w > 12) return "WAIST";
  if (is.min[1] > 29 && Math.abs(is.c[0]) < 3 && w < 16) return "COLLAR";
  if (Math.abs(is.c[0]) < 1.5 && is.c[2] > 1 && is.c[1] > 22 && is.c[1] < 35 && w < 3) return "PLACKET";
  if (Math.abs(is.c[0]) > 8.5 && h < 4.5 && is.min[1] > 14) return `CUFF_${side}`;
  if (Math.abs(is.c[0]) > 8 && h > 5 && is.min[1] > 14) return `SLEEVE_${side}`;
  if (Math.abs(is.c[0]) > 7 && is.min[1] < 3 && w < 3.5) return `SIDE_${side}`;
  if (h > 15) return is.c[2] > -0.5 ? "FRONT" : "BACK";
  return "DROP";
}

let islands = islandsOf(shirt).map((is) => ({ ...is, piece: classify(is) }));

// Two-layer models (outer and inner fabric with their own UVs): keep the outer one.
const kept = [];
for (const is of islands.filter((i) => i.piece !== "DROP").sort((a, b) => b.r - a.r)) {
  const twin = kept.find(
    (k) => k.piece === is.piece && [0, 1, 2].every((a) => Math.abs(k.min[a] - is.min[a]) < 0.6 && Math.abs(k.max[a] - is.max[a]) < 0.6) && Math.abs(k.tris.length - is.tris.length) / k.tris.length < 0.1
  );
  if (!twin) kept.push(is);
}
islands = kept;

console.log(`style ${style}: ${islands.length} islands`);
for (const is of islands)
  console.log(`  ${is.piece.padEnd(12)} tris ${String(is.tris.length).padStart(6)} c [${is.c.map((v) => v.toFixed(1))}] area ${is.area.toFixed(1)}`);

// ---------------------------------------------------------------------------
// 4. New UV layout: each island upright, not mirrored, at true scale, packed by piece
// ---------------------------------------------------------------------------
const ORDER = ["FRONT", "BACK", "SLEEVE_LEFT", "SLEEVE_RIGHT", "SIDE_LEFT", "SIDE_RIGHT", "COLLAR", "PLACKET", "CUFF_LEFT", "CUFF_RIGHT", "WAIST"];
const ROW_BREAK_BEFORE = new Set(["SLEEVE_LEFT"]);
const GAP = 1.6;

const newUV = new Float32Array(shirt.uv.length);
const placed = [];
for (const is of islands) {
  const vs = is.verts;
  // Island scale (world units per original UV unit) and orientation.
  let uvArea = 0, signAgree = 0;
  const grad = [0, 0]; // direction of world "up" (y) in UV space
  for (const t of is.tris) {
    const [a, b, c] = [shirt.index[t], shirt.index[t + 1], shirt.index[t + 2]];
    const du1 = shirt.uv[2 * b] - shirt.uv[2 * a], dv1 = shirt.uv[2 * b + 1] - shirt.uv[2 * a + 1];
    const du2 = shirt.uv[2 * c] - shirt.uv[2 * a], dv2 = shirt.uv[2 * c + 1] - shirt.uv[2 * a + 1];
    const det = du1 * dv2 - du2 * dv1;
    uvArea += Math.abs(det) / 2;
    // Handedness: UV winding vs the 3D winding seen from outside (vertex normals point out).
    const e1 = [0, 1, 2].map((k) => shirt.pos[3 * b + k] - shirt.pos[3 * a + k]);
    const e2 = [0, 1, 2].map((k) => shirt.pos[3 * c + k] - shirt.pos[3 * a + k]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nrm = [0, 1, 2].map((k) => shirt.nor[3 * a + k] + shirt.nor[3 * b + k] + shirt.nor[3 * c + k]);
    const facing = cr[0] * nrm[0] + cr[1] * nrm[1] + cr[2] * nrm[2];
    signAgree += Math.sign(det) * Math.sign(facing) * Math.abs(det);
    if (Math.abs(det) < 1e-12) continue;
    // Gradient of world y over the triangle in UV space.
    const dy1 = shirt.pos[3 * b + 1] - shirt.pos[3 * a + 1], dy2 = shirt.pos[3 * c + 1] - shirt.pos[3 * a + 1];
    grad[0] += (dy1 * dv2 - dy2 * dv1) / det * Math.abs(det);
    grad[1] += (du1 * dy2 - du2 * dy1) / det * Math.abs(det);
  }
  const scale = Math.sqrt(is.area / uvArea);
  const mirror = signAgree < 0;
  // Local coords in world units, mirrored if needed.
  let pts = vs.map((i) => [(mirror ? -1 : 1) * shirt.uv[2 * i] * scale, shirt.uv[2 * i + 1] * scale]);
  let g = [(mirror ? -1 : 1) * grad[0], grad[1]];
  // Rotate so world-up points to +v. Body pieces snap to 90°; others follow the gradient.
  let angle = Math.atan2(g[0], g[1]); // rotate by +angle maps g onto +v
  if (["FRONT", "BACK", "SIDE_LEFT", "SIDE_RIGHT", "WAIST", "COLLAR", "PLACKET", "CUFF_LEFT", "CUFF_RIGHT"].includes(is.piece)) angle = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  const rotate = (a) => { const [cs, sn] = [Math.cos(a), Math.sin(a)]; return pts.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]); };
  const extent = (list) => [Math.max(...list.map((p) => p[0])) - Math.min(...list.map((p) => p[0])), Math.max(...list.map((p) => p[1])) - Math.min(...list.map((p) => p[1]))];
  let rotated = rotate(angle);
  // Bands (collar, cuffs, waist) lie with their long side across, whichever way "up" is.
  if (["COLLAR", "CUFF_LEFT", "CUFF_RIGHT", "WAIST"].includes(is.piece)) {
    const [w0, h0] = extent(rotated);
    if (h0 > w0) {
      // Of the two quarter turns, keep the one that leaves world-up pointing more upwards.
      const options = [angle + Math.PI / 2, angle - Math.PI / 2];
      const upness = (a) => g[0] * Math.sin(a) + g[1] * Math.cos(a);
      angle = upness(options[0]) >= upness(options[1]) ? options[0] : options[1];
      rotated = rotate(angle);
    }
  }
  pts = rotated;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  placed.push({ is, vs, pts, box, w: box.x1 - box.x0, h: box.y1 - box.y0, mirror, angle });
}

// Matching parts (front & back, left & right) get exactly the same outer size on
// the sheet, so a design can be shared between them and the template lines up.
// The pieces differ by a few percent at most, so each is stretched halfway.
const PAIRS = [["FRONT", "BACK"], ["SLEEVE_LEFT", "SLEEVE_RIGHT"], ["SIDE_LEFT", "SIDE_RIGHT"], ["CUFF_LEFT", "CUFF_RIGHT"]];
for (const [a, b] of PAIRS) {
  const pa = placed.filter((p) => p.is.piece === a), pb = placed.filter((p) => p.is.piece === b);
  if (pa.length !== 1 || pb.length !== 1) continue;
  const w = (pa[0].w + pb[0].w) / 2, h = (pa[0].h + pb[0].h) / 2;
  for (const p of [pa[0], pb[0]]) {
    const [kx, ky] = [w / p.w, h / p.h];
    p.pts = p.pts.map(([px, py]) => [p.box.x0 + (px - p.box.x0) * kx, p.box.y0 + (py - p.box.y0) * ky]);
    p.box = { x0: p.box.x0, y0: p.box.y0, x1: p.box.x0 + w, y1: p.box.y0 + h };
    console.log(`  match ${p.is.piece.padEnd(12)} stretch ${((kx - 1) * 100).toFixed(1)}% × ${((ky - 1) * 100).toFixed(1)}%`);
    p.w = w;
    p.h = h;
  }
}

// Real-world scale: a size M jersey is about 72 cm from the high point of the
// shoulder (next to the collar) down to the hem, measured on the front.
const M_BODY_LENGTH_CM = 72;
{
  const front = islands.filter((is) => is.piece === "FRONT").flatMap((is) => is.verts);
  const body = islands.filter((is) => ["FRONT", "BACK", "SIDE_LEFT", "SIDE_RIGHT"].includes(is.piece)).flatMap((is) => is.verts);
  const shoulder = Math.max(...front.filter((i) => Math.abs(shirt.pos[3 * i]) > 3 && Math.abs(shirt.pos[3 * i]) < 6).map((i) => shirt.pos[3 * i + 1]));
  const hem = Math.min(...body.map((i) => shirt.pos[3 * i + 1]));
  var cmPerUnit = M_BODY_LENGTH_CM / (shoulder - hem);
  console.log(`  body length ${(shoulder - hem).toFixed(1)} units → ${cmPerUnit.toFixed(3)} cm per unit (size M)`);
}

placed.sort((a, b) => ORDER.indexOf(a.is.piece) - ORDER.indexOf(b.is.piece) || a.is.c[0] - b.is.c[0]);
// Shelf packing (sheet coords: x right, y down). Width = front + back side by side, or the widest island.
const bodyWidth = placed.filter((p) => p.is.piece === "FRONT" || p.is.piece === "BACK").reduce((s, p) => s + p.w + GAP, GAP);
const sleevesWidth = placed.filter((p) => p.is.piece.startsWith("SLEEVE")).reduce((s, p) => s + p.w + GAP, GAP);
const sheetWidth = Math.max(bodyWidth, sleevesWidth, ...placed.map((p) => p.w + 2 * GAP));
let x = GAP, y = GAP, rowH = 0;
for (const p of placed) {
  if ((ROW_BREAK_BEFORE.has(p.is.piece) && x > GAP && !placed.some((q) => q !== p && q.is.piece === p.is.piece && q.sx !== undefined)) || x + p.w + GAP > sheetWidth) {
    x = GAP; y += rowH + GAP; rowH = 0;
  }
  p.sx = x; p.sy = y;
  x += p.w + GAP;
  rowH = Math.max(rowH, p.h);
}
const sheetHeight = y + rowH + GAP;
for (const p of placed) {
  p.vs.forEach((i, k) => {
    const [lx, ly] = p.pts[k];
    // In local coords +y is "up"; on the sheet y grows downwards.
    const sx = p.sx + (lx - p.box.x0);
    const sy = p.sy + (p.box.y1 - ly);
    newUV[2 * i] = sx / sheetWidth;
    newUV[2 * i + 1] = 1 - sy / sheetHeight;
  });
  console.log(`  layout ${p.is.piece.padEnd(12)} at (${p.sx.toFixed(1)}, ${p.sy.toFixed(1)}) ${p.w.toFixed(1)}×${p.h.toFixed(1)} mirror=${p.mirror} rot=${Math.round((p.angle * 180) / Math.PI)}°`);
}
console.log(`  sheet ${sheetWidth.toFixed(1)} × ${sheetHeight.toFixed(1)} units`);

// ---------------------------------------------------------------------------
// 5. Write the asset: one mesh per piece (+ BUTTONS)
// ---------------------------------------------------------------------------
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene("jersey").setExtras({ jerseyAsset: 2, style, sheet: { width: sheetWidth, height: sheetHeight }, height: TARGET_HEIGHT, cmPerUnit, size: "M" });
const material = doc.createMaterial("fabric").setDoubleSided(true);

function addMesh(name, verts, tris, mesh, uvs) {
  const remap = new Map(verts.map((v, k) => [v, k]));
  const pos = new Float32Array(verts.length * 3), nor = new Float32Array(verts.length * 3), uv = new Float32Array(verts.length * 2);
  verts.forEach((v, k) => {
    pos.set(mesh.pos.slice(3 * v, 3 * v + 3), 3 * k);
    nor.set(mesh.nor.slice(3 * v, 3 * v + 3), 3 * k);
    if (uvs) uv.set([uvs[2 * v], uvs[2 * v + 1]], 2 * k);
  });
  const index = new Uint32Array(tris.length * 3);
  tris.forEach((t, k) => index.set([remap.get(mesh.index[t]), remap.get(mesh.index[t + 1]), remap.get(mesh.index[t + 2])], 3 * k));
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buffer))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(nor).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(index).setBuffer(buffer))
    .setMaterial(material);
  if (uvs) prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(uv).setBuffer(buffer));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
}

for (const piece of ORDER) {
  const parts = placed.filter((p) => p.is.piece === piece);
  if (!parts.length) continue;
  addMesh(piece, [...new Set(parts.flatMap((p) => p.vs))], parts.flatMap((p) => p.is.tris), shirt, newUV);
}
if (buttons) {
  const all = Array.from({ length: buttons.index.length / 3 }, (_, k) => 3 * k);
  addMesh("BUTTONS", [...new Set(buttons.index)], all, buttons, null);
}

const target = Number(process.env.SIMPLIFY ?? 1);
if (target < 1) {
  await MeshoptSimplifier.ready;
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: target, error: 0.0005, lockBorder: true }));
}
await MeshoptEncoder.ready;
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(output, doc);
console.log("written", output);
