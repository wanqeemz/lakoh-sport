// SKRIP ALAT: fungsi kongsi untuk memecahkan model 3D kepada bahagian (islands).
// Shared: world-space triangles of every primitive, split into connected islands,
// in a normalised frame (height 38 units, y from 0, x/z centred).
export const TARGET_HEIGHT = 38;

function mat4MulVec(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

/** All primitives with world-space positions. */
export function worldPrimitives(doc) {
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    mesh.listPrimitives().forEach((prim, k) => {
      const pos = prim.getAttribute("POSITION");
      const world = new Float32Array(pos.getCount() * 3);
      const el = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, el);
        world.set(mat4MulVec(m, el[0], el[1], el[2]), i * 3);
      }
      out.push({ node, mesh, prim, name: `${node.getName()}/${mesh.getName()}#${k}:${prim.getMaterial()?.getName() ?? ""}`, world });
    });
  }
  return out;
}

export function normaliser(prims) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims)
    for (let i = 0; i < p.world.length; i += 3)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], p.world[i + a]);
        hi[a] = Math.max(hi[a], p.world[i + a]);
      }
  const scale = TARGET_HEIGHT / (hi[1] - lo[1]);
  const offset = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2];
  return { scale, offset, apply: (x, y, z) => [(x + offset[0]) * scale, (y + offset[1]) * scale, (z + offset[2]) * scale] };
}

/** Connected islands (by shared vertex index) of one primitive. */
export function primitiveIslands(prim) {
  const idx = prim.getIndices().getArray();
  const n = prim.getAttribute("POSITION").getCount();
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(idx[t]);
    parent[find(idx[t + 1])] = r;
    parent[find(idx[t + 2])] = r;
  }
  const groups = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(idx[t]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(t);
  }
  return [...groups.values()];
}

export function loadIslands(doc, { minTris = 20 } = {}) {
  const prims = worldPrimitives(doc);
  const norm = normaliser(prims);
  const islands = [];
  for (const p of prims) {
    const idx = p.prim.getIndices().getArray();
    const uv = p.prim.getAttribute("TEXCOORD_0");
    const uvEl = [0, 0];
    for (const tris of primitiveIslands(p.prim)) {
      if (tris.length < minTris) continue;
      const verts = new Set();
      for (const t of tris) for (let k = 0; k < 3; k++) verts.add(idx[t + k]);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], c = [0, 0, 0];
      const uvb = [Infinity, Infinity, -Infinity, -Infinity];
      let r = 0;
      for (const i of verts) {
        const q = norm.apply(p.world[3 * i], p.world[3 * i + 1], p.world[3 * i + 2]);
        for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], q[a]); max[a] = Math.max(max[a], q[a]); c[a] += q[a]; }
        r += Math.hypot(q[0], q[2]);
        if (uv) {
          uv.getElement(i, uvEl);
          uvb[0] = Math.min(uvb[0], uvEl[0]); uvb[1] = Math.min(uvb[1], uvEl[1]);
          uvb[2] = Math.max(uvb[2], uvEl[0]); uvb[3] = Math.max(uvb[3], uvEl[1]);
        }
      }
      islands.push({ source: p, mesh: p.name, tris: tris.length, triList: tris, verts, c: c.map((v) => v / verts.size), min, max, uv: uvb, r: r / verts.size });
    }
  }
  islands.sort((a, b) => b.tris - a.tris);
  return { prims, norm, islands };
}
