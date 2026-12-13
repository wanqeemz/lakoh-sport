// Muat semua gambar dan fon yang digunakan dalam reka bentuk sebelum dilukis.
import { useEffect, useMemo, useState } from "react";

import { assetUrl } from "@/lib/custom-jersey";
import { splitLettering, type DesignLayer, type Lettering, type LetteringFont, type LetteringStyle } from "@/lib/jersey-design";
import { ensureFontLoaded } from "./lettering-fonts";

/**
 * Uploaded design images, loaded once per page and shared by the editor, the
 * 3D view and print files. Loaded with CORS so canvases stay usable as WebGL
 * textures and can be exported.
 */
const cache = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<void>>();

function loadImage(fileUrl: string) {
  let request = pending.get(fileUrl);
  if (!request) {
    request = new Promise<void>((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onload = () => {
        cache.set(fileUrl, image);
        resolve();
      };
      image.onerror = () => {
        pending.delete(fileUrl);
        console.warn("Unable to load design image:", fileUrl);
        resolve();
      };
      image.src = assetUrl(fileUrl)!;
    });
    pending.set(fileUrl, request);
  }
  return request;
}

/** Load every image (and the lettering font) a design uses; re-renders when ready. */
// Hook: pulangkan gambar yang sudah dimuat.
export function useDesignAssets(design: { layers: DesignLayer[]; lettering: LetteringStyle | Lettering }) {
  const urls = useMemo(
    () => [...new Set(design.layers.flatMap((layer) => (layer.kind === "image" ? [layer.fileUrl] : [])))].sort().join("|"),
    [design.layers]
  );
  const { name, number } = splitLettering(design.lettering);
  const fonts = [...new Set<LetteringFont>([name.font, number.font])].join("|");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const list = urls ? urls.split("|") : [];
    const fontList = fonts.split("|") as LetteringFont[];
    void Promise.all([...list.map(loadImage), ...fontList.map(ensureFontLoaded)]).then(() => {
      if (active) setVersion((current) => current + 1);
    });
    return () => {
      active = false;
    };
  }, [urls, fonts]);

  // A new Map each time something finished loading, so consumers re-render.
  const images = useMemo(() => {
    void version;
    return new Map(cache);
  }, [version]);

  return { images, version };
}
