// SKRIP ALAT (dijalankan manual): analisis bahagian model 3D jersi.
// Print every connected island of a model in normalised world space
// (height 38, y from 0, centred in x/z). Usage: node analyze.mjs <file.glb>
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { loadIslands } from "./islands.mjs";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const { islands, norm } = loadIslands(doc);
console.log("normalise", JSON.stringify(norm));
for (const is of islands) {
  console.log(
    `${is.mesh.padEnd(28)} tris ${String(is.tris).padStart(6)} c [${is.c.map((v) => v.toFixed(1)).join(", ")}] ` +
      `min [${is.min.map((v) => v.toFixed(1)).join(", ")}] max [${is.max.map((v) => v.toFixed(1)).join(", ")}] uv [${is.uv.map((v) => v.toFixed(3)).join(", ")}] r ${is.r.toFixed(2)}`
  );
}
