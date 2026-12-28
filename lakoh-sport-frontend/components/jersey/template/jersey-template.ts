// TEMPLAT JERSI 2D: bentuk corak setiap bahagian jersi diambil dari model 3D,
// supaya pelanggan boleh mereka bentuk di atas kertas rata (flat pattern).
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

import { JERSEY_PIECES, stylePieces, type CollarStyle, type JerseyPiece, type JerseyStyle } from "@/lib/jersey-design";
import { buildSleeveless } from "./sleeveless";

/**
 * The flat pattern template of a jersey style, built from its 3D model.
 *
 * Each style has its own model (public/models/jerseys/style-*.glb, made from the
 * uploaded models by scripts/jersey-assets). In those files every pattern piece
 * is its own mesh named after the piece (FRONT, BACK, SLEEVE_LEFT, …), and the
 * UVs are a pattern sheet with every piece upright, not mirrored and at true
 * fabric scale. The template is that sheet:
 *
 *   template x = u × sheet width           (left → right)
 *   template y = (1 − v) × sheet height    (top → bottom)
 *
 * so whatever is drawn on the template is exactly what appears on the 3D shirt.
 */

export const STYLE_MODELS: Record<CollarStyle, string> = {
  ROUND: "/models/jerseys/style-round.glb",
  BUTTON: "/models/jerseys/style-button.glb",
  RETRO: "/models/jerseys/style-retro.glb",
};

// Point: satu titik [x, y] pada corak rata (dalam unit templat; 1 unit lebih kurang 2 cm pada jersi saiz M).
export type Point = [number, number];

// TemplatePiece: satu bahagian jersi pada corak rata (contoh FRONT, BACK, SLEEVE_LEFT): garis bentuknya, kotak sempadan dan titik tengah.
export type TemplatePiece = {
  key: JerseyPiece;
  /** Outline polygon of each island of this piece. */
  islands: Point[][];
  bbox: { x0: number; y0: number; x1: number; y1: number };
  center: { x: number; y: number };
};

// JerseyTemplate: seluruh corak rata satu gaya jersi: semua bahagian, saiz kertas corak, dan skala cm setiap unit.
export type JerseyTemplate = {
  style: JerseyStyle;
  /** The pieces this style has, in sheet order. */
  pieceKeys: JerseyPiece[];
  /** Shirt geometry per piece (model units: 38 tall, facing +z, wearer's left = +x). */
  parts: { piece: JerseyPiece; geometry: THREE.BufferGeometry }[];
  /** Solid-colour extras in the trim colour (buttons, armhole binding). */
  trims: THREE.BufferGeometry[];
  /** Real size: centimetres per template unit on a jersey of `size` (from the model). */
  cmPerUnit: number;
  size: string;
  /** Sheet size in template units (= model units). */
  unitsPerU: number;
  unitsPerV: number;
  width: number;
  height: number;
  pieces: Partial<Record<JerseyPiece, TemplatePiece>>;
};

const MODEL_HEIGHT_UNITS = 38;
// A download that stalls counts as failed, so the customer gets "Try again" instead of an endless spinner.
const LOAD_TIMEOUT_MS = 45_000;

// ---------------------------------------------------------------------------
// Building the template
// ---------------------------------------------------------------------------

// FUNGSI: polygonArea - luas poligon (rumus shoelace); digunakan untuk membuang serpihan kecil yang tidak penting.
function polygonArea(points: Point[]) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area / 2);
}

/**
 * Outline of every island of a piece, in template units.
 *
 * Found from a raster of the piece's triangles rather than from mesh edges:
 * garment models often have overlapping fabric layers sharing UVs (hems,
 * folds), which makes edge-based outlines fall apart.
 */
const OUTLINE_PX_PER_UNIT = 16;

// Dapatkan garis luar setiap bahagian dari peta UV model 3D.
/**
 * FUNGSI: pieceOutlines (inti designer 3D)
 * APA: Dapatkan garis bentuk satu bahagian jersi pada corak rata, terus daripada model 3D.
 * CARA:
 *   1. Setiap bucu model 3D ada koordinat UV (u, v) antara 0 dan 1, iaitu kedudukannya pada "kain rata".
 *   2. Tukar UV kepada koordinat templat: x = u x lebar, y = (1 - v) x tinggi.
 *   3. Lukis semua segi tiga bahagian itu pada grid kecil, kemudian jejaki tepinya untuk mendapatkan garis bentuk.
 * KENAPA PENTING: kerana templat dibina daripada UV model yang SAMA, apa yang dilukis pada corak rata akan
 *   muncul tepat di tempat yang sama pada jersi 3D.
 */
export function pieceOutlines(geometry: THREE.BufferGeometry, width: number, height: number): Point[][] {
  const uv = geometry.getAttribute("uv");
  const ids = geometry.getIndex()!.array;
  const toTemplate = (i: number): Point => [uv.getX(i) * width, (1 - uv.getY(i)) * height];

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const [x, y] = toTemplate(i);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (!Number.isFinite(x0)) return [];
  const k = OUTLINE_PX_PER_UNIT, pad = 2;
  const w = Math.ceil((x1 - x0) * k) + 2 * pad, h = Math.ceil((y1 - y0) * k) + 2 * pad;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.setTransform(k, 0, 0, k, (pad - x0 * k), (pad - y0 * k));
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1 / k; // close hairline gaps between triangles
  ctx.lineJoin = "round";
  const path = new Path2D();
  for (let t = 0; t < ids.length; t += 3) {
    const [a, b, c] = [toTemplate(ids[t]), toTemplate(ids[t + 1]), toTemplate(ids[t + 2])];
    path.moveTo(a[0], a[1]);
    path.lineTo(b[0], b[1]);
    path.lineTo(c[0], c[1]);
    path.closePath();
  }
  ctx.fill(path);
  ctx.stroke(path);
  const alpha = ctx.getImageData(0, 0, w, h).data;
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = alpha[i * 4 + 3] > 96 ? 1 : 0;
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? filled[y * w + x] : 0);

  // Connected blobs (4-neighbour), then the outer pixel-edge loop of each.
  const label = new Int32Array(w * h).fill(-1);
  const outlines: Point[][] = [];
  const toUnits = ([px, py]: [number, number]): Point => [x0 + (px - pad) / k, y0 + (py - pad) / k];
  for (let start = 0; start < w * h; start++) {
    if (!filled[start] || label[start] >= 0) continue;
    const blob = outlines.length + 1000;
    const stack = [start];
    label[start] = blob;
    let size = 0;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const px = p % w, py = (p - px) / w;
      for (const [nx, ny] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
        const q = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && filled[q] && label[q] < 0) {
          label[q] = blob;
          stack.push(q);
        }
      }
    }
    if (size < k * k * 0.25) continue; // specks smaller than ~0.25 unit²

    // Start on the top edge of the blob's first pixel and walk with the blob on
    // the right (clockwise on screen), turning right whenever possible.
    const sx = start % w, sy = (start - sx) / w;
    const inBlob = (x: number, y: number) => at(x, y) === 1 && label[y * w + x] === blob;
    const loop: [number, number][] = [];
    // Direction: 0 right, 1 down, 2 left, 3 up. Position = pixel corner.
    let [cx, cy, dir] = [sx, sy, 0];
    const dx = [1, 0, -1, 0], dy = [0, 1, 0, -1];
    for (let guard = 0; guard < 4 * w * h; guard++) {
      loop.push([cx, cy]);
      cx += dx[dir];
      cy += dy[dir];
      if (cx === sx && cy === sy && dir === 0 && loop.length > 1) break;
      // Pixels ahead-left and ahead-right of the corner, relative to the direction.
      const right = [[cx, cy], [cx - 1, cy], [cx - 1, cy - 1], [cx, cy - 1]]; // cell to the right of each direction
      const left = [[cx, cy - 1], [cx, cy], [cx - 1, cy], [cx - 1, cy - 1]];
      const [rx, ry] = right[dir], [lx, ly] = left[dir];
      if (inBlob(rx, ry) && inBlob(lx, ly)) dir = (dir + 3) % 4; // blocked ahead: turn left
      else if (!inBlob(rx, ry)) dir = (dir + 1) % 4; // nothing on the right: turn right
      if (cx === sx && cy === sy && dir === 0) break;
    }
    const simplified = simplifyLoop(loop, 0.75);
    if (simplified.length >= 3) outlines.push(simplified.map(toUnits));
  }
  outlines.sort((a, b) => polygonArea(b) - polygonArea(a));
  return outlines;
}

/** Douglas–Peucker on a closed loop (tolerance in pixels). */
// FUNGSI: simplifyLoop - kurangkan bilangan titik pada garis bentuk tanpa mengubah rupanya (lebih ringan untuk dilukis).
function simplifyLoop(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 4) return points;
  const simplify = (list: [number, number][]): [number, number][] => {
    if (list.length < 3) return list;
    const [ax, ay] = list[0], [bx, by] = list[list.length - 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0, index = 0;
    for (let i = 1; i < list.length - 1; i++) {
      const [px, py] = list[i];
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > worst) [worst, index] = [d, i];
    }
    if (worst <= tolerance) return [list[0], list[list.length - 1]];
    return [...simplify(list.slice(0, index + 1)).slice(0, -1), ...simplify(list.slice(index))];
  };
  const half = Math.floor(points.length / 2);
  const first = simplify(points.slice(0, half + 1));
  const second = simplify([...points.slice(half), points[0]]);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

// FUNGSI: makePiece - bina TemplatePiece (garis bentuk, kotak sempadan, titik tengah) daripada pulau-pulau garis bentuk.
function makePiece(key: JerseyPiece, islands: Point[][]): TemplatePiece {
  const xs = islands.flat().map((p) => p[0]);
  const ys = islands.flat().map((p) => p[1]);
  const bbox = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  return { key, islands, bbox, center: { x: (bbox.x0 + bbox.x1) / 2, y: (bbox.y0 + bbox.y1) / 2 } };
}

/** Plain float geometry in model units (the files are quantised). */
// FUNGSI: bakedGeometry - salin geometri mesh bersama kedudukan/putarannya dalam model, supaya semua bahagian berada dalam ruang yang sama.
function bakedGeometry(mesh: THREE.Mesh) {
  const source = mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"] as const) {
    const attribute = source.getAttribute(name);
    if (!attribute) continue;
    const size = attribute.itemSize;
    const array = new Float32Array(attribute.count * size);
    for (let i = 0; i < attribute.count; i++) {
      array[i * size] = attribute.getX(i);
      if (size > 1) array[i * size + 1] = attribute.getY(i);
      if (size > 2) array[i * size + 2] = attribute.getZ(i);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  const index = source.getIndex();
  if (index) geometry.setIndex(Array.from(index.array));
  mesh.updateWorldMatrix(true, false);
  geometry.applyMatrix4(mesh.matrixWorld);
  return geometry;
}

type SheetInfo = { width: number; height: number; cmPerUnit: number; size: string };

// Bina templat lengkap bagi satu gaya jersi.
/**
 * FUNGSI: buildJerseyTemplate
 * APA: Bina templat corak rata lengkap bagi satu gaya jersi daripada model 3D yang dimuat.
 * CARA: cari setiap mesh yang dinamakan ikut bahagian (FRONT, BACK, ...), ambil bahagian yang wujud untuk gaya itu
 *   (contoh tanpa lengan untuk sleeveless), dan jalankan pieceOutlines bagi setiap satu.
 */
export function buildJerseyTemplate(scene: THREE.Object3D, style: JerseyStyle, sheet: SheetInfo): JerseyTemplate {
  const meshes = new Map<string, THREE.Mesh>();
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      // The piece name is on the mesh or its node.
      const name = [object.name, object.parent?.name ?? ""].find((n) => /^[A-Z_]+$/.test(n)) ?? object.name;
      meshes.set(name, object);
    }
  });

  let parts = stylePieces(style)
    .filter((piece) => meshes.has(piece))
    .map((piece) => ({ piece, geometry: bakedGeometry(meshes.get(piece)!) }));
  const trims: THREE.BufferGeometry[] = [];
  const buttons = meshes.get("BUTTONS");
  if (buttons) trims.push(bakedGeometry(buttons));

  if (style.sleeves === "SLEEVELESS") {
    const result = buildSleeveless(parts);
    parts = result.parts;
    if (result.binding) trims.push(result.binding);
  }

  const pieces: Partial<Record<JerseyPiece, TemplatePiece>> = {};
  for (const { piece, geometry } of parts) {
    const islands = pieceOutlines(geometry, sheet.width, sheet.height);
    if (islands.length) pieces[piece] = makePiece(piece, islands);
  }

  return {
    style,
    pieceKeys: JERSEY_PIECES.filter((piece) => pieces[piece]),
    parts: parts.filter(({ piece }) => pieces[piece]),
    trims,
    cmPerUnit: sheet.cmPerUnit,
    size: sheet.size,
    unitsPerU: sheet.width,
    unitsPerV: sheet.height,
    width: sheet.width,
    height: sheet.height,
    pieces,
  };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

// FUNGSI: pointInPolygon - adakah titik berada di dalam poligon (kaedah ray casting).
function pointInPolygon(x: number, y: number, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// FUNGSI: pointInPiece - adakah titik berada di dalam satu bahagian jersi.
export function pointInPiece(piece: TemplatePiece, x: number, y: number) {
  return piece.islands.some((island) => pointInPolygon(x, y, island));
}

/** The piece under a template point, if any. */
// Cari bahagian jersi di bawah titik tetikus.
// FUNGSI: pieceAt - bahagian jersi mana yang diklik pada corak rata (null jika di luar).
export function pieceAt(template: JerseyTemplate, x: number, y: number): JerseyPiece | null {
  for (const key of template.pieceKeys) {
    if (pointInPiece(template.pieces[key]!, x, y)) return key;
  }
  return null;
}

/** A piece of the template (falls back to the front for pieces this style doesn't have). */
// FUNGSI: templatePiece - ambil satu bahagian daripada templat ikut namanya.
export function templatePiece(template: JerseyTemplate, piece: JerseyPiece): TemplatePiece {
  return template.pieces[piece] ?? template.pieces.FRONT!;
}

// ---------------------------------------------------------------------------
// Loading (once per style) + React hook
// ---------------------------------------------------------------------------

// TemplateState: status memuat templat: loading, ready (bersama templat), atau error (bersama mesej).
export type TemplateState =
  | { status: "loading" }
  | { status: "ready"; template: JerseyTemplate }
  | { status: "error"; error: string };

// styleKey: kunci cache bagi satu gaya, contoh "RETRO/SHORT".
const styleKey = (style: JerseyStyle) => `${style.collar}/${style.sleeves}`;
const states = new Map<string, TemplateState>();
const promises = new Map<string, Promise<JerseyTemplate>>();
const listeners = new Set<() => void>();
const LOADING: TemplateState = { status: "loading" };

let loader: GLTFLoader | null = null;
const sceneCache = new Map<CollarStyle, Promise<{ scene: THREE.Object3D; sheet: SheetInfo }>>();

/**
 * FUNGSI: loadScene
 * APA: Muat fail model 3D (.glb) bagi satu jenis kolar, SEKALI sahaja (disimpan dalam sceneCache).
 * CARA: GLTFLoader dengan penyahmampat Meshopt (model dimampatkan supaya lebih kecil untuk dimuat turun).
 *   Ada had masa; jika terlalu lama, ia gagal dengan mesej yang jelas dan boleh dicuba semula.
 *   Model mesti ada maklumat "sheet" (saiz kertas corak), jika tidak ia ditolak.
 */
function loadScene(collar: CollarStyle) {
  let promise = sceneCache.get(collar);
  if (!promise) {
    loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${STYLE_MODELS[collar]} took too long to load`)), LOAD_TIMEOUT_MS);
    });
    promise = Promise.race([loader.loadAsync(STYLE_MODELS[collar]), timeout]).finally(() => clearTimeout(timer)).then((gltf) => {
      const extras = gltf.scene.userData as { sheet?: { width: number; height: number }; height?: number; cmPerUnit?: number; size?: string };
      if (!extras.sheet) throw new Error(`${STYLE_MODELS[collar]} is not a jersey asset (no sheet size)`);
      if (extras.height && Math.abs(extras.height - MODEL_HEIGHT_UNITS) > 0.01) console.warn("Unexpected jersey model height", extras.height);
      return { scene: gltf.scene, sheet: { ...extras.sheet, cmPerUnit: extras.cmPerUnit ?? 2, size: extras.size ?? "M" } };
    });
    sceneCache.set(collar, promise);
    promise.catch(() => sceneCache.delete(collar));
  }
  return promise;
}

/** Load (once) the template of a style. */
// Muat model 3D dan bina templat (disimpan dalam cache).
// FUNGSI: loadJerseyTemplate - muat model dan bina templat bagi satu gaya (sekali sahaja, disimpan), dan maklumkan komponen bila siap atau gagal.
export function loadJerseyTemplate(style: JerseyStyle): Promise<JerseyTemplate> {
  const key = styleKey(style);
  let promise = promises.get(key);
  if (!promise) {
    // Trying again after an error: show the spinner.
    const retrying = states.get(key)?.status === "error";
    states.set(key, LOADING);
    if (retrying) listeners.forEach((listener) => listener());
    promise = loadScene(style.collar).then(({ scene, sheet }) => buildJerseyTemplate(scene, style, sheet));
    promises.set(key, promise);
    promise
      .then((template) => states.set(key, { status: "ready", template }))
      .catch((error: unknown) => {
        console.error("Unable to load jersey model:", error);
        promises.delete(key);
        states.set(key, { status: "error", error: "We couldn't load the jersey. Check your connection and try again." });
      })
      .finally(() => listeners.forEach((listener) => listener()));
  }
  return promise;
}

// FUNGSI: subscribe - daftar pendengar supaya komponen dilukis semula bila status templat berubah.
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The template of a style (starts loading it if needed). */
// Hook React untuk menggunakan templat dalam komponen.
// HOOK: useJerseyTemplate - digunakan oleh designer untuk mendapatkan templat gaya semasa (dan status memuat).
export function useJerseyTemplate(style: JerseyStyle): TemplateState {
  const key = styleKey(style);
  return useSyncExternalStore(
    subscribe,
    () => {
      // After an error, wait for "Try again": loading here would repeat without end.
      if (!promises.has(key) && states.get(key)?.status !== "error") void loadJerseyTemplate(style).catch(() => {});
      return states.get(key) ?? LOADING;
    },
    () => LOADING
  );
}
