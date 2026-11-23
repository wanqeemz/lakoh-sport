# Jersey model assets

The designer loads one small file per collar style from `public/models/jerseys/`:

| Style | File | Made from |
|---|---|---|
| Round neck (and sleeveless) | `style-round.glb` | `roundneck_jersey_collar.glb` |
| Button collar (polo) | `style-button.glb` | `retro_collar_jersey.glb` (the polo with 3 buttons) |
| Retro V collar | `style-retro.glb` | `Button_jersey.glb` (the V-neck soccer shirt) |

`build-assets.mjs` makes them: it bakes the model's transforms, scales it to 38 units
tall (≈ 2 cm per unit), splits the shirt into named pattern pieces (FRONT, BACK,
SLEEVE_LEFT, …), keeps only the outer fabric layer, lays every piece out on a fresh
UV sheet (upright, not mirrored, true fabric scale), drops the original textures and
compresses the result with meshopt.

The original models are kept in `source/` (not in `public/`, so they are not downloadable,
and not in git because they are large: keep your own backup of them).

To rebuild after replacing a model:

```
cd scripts/jersey-assets
npm install
npm run build
```

`node analyze.mjs <model.glb>` lists a model's parts, which helps when a new model's
parts aren't recognised (see `classify()` in `build-assets.mjs`).

Sleeveless is not a separate model: the round-neck sleeves are cut at the shoulder in
the browser (`components/jersey/template/sleeveless.ts`).
