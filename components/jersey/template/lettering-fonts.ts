// Fon tulisan nama/nombor: format fon untuk kanvas dan pastikan fon dimuat.
import { Anton, Bebas_Neue, Black_Ops_One, Graduate, Russo_One, Teko } from "next/font/google";

import type { LetteringFont } from "@/lib/jersey-design";

// Sports lettering fonts for player names and numbers (loaded once, self-hosted by Next.js).
const graduate = Graduate({ weight: "400", subsets: ["latin"], display: "block" });
const bebas = Bebas_Neue({ weight: "400", subsets: ["latin"], display: "block" });
const anton = Anton({ weight: "400", subsets: ["latin"], display: "block" });
const russo = Russo_One({ weight: "400", subsets: ["latin"], display: "block" });
const blackOps = Black_Ops_One({ weight: "400", subsets: ["latin"], display: "block" });
const teko = Teko({ weight: "600", subsets: ["latin"], display: "block" });

/** CSS font-family + weight for each lettering font, usable in CSS and on canvas. */
export const LETTERING_FONT_CSS: Record<LetteringFont, { family: string; weight: number }> = {
  VARSITY: { family: graduate.style.fontFamily, weight: 400 },
  BEBAS: { family: bebas.style.fontFamily, weight: 400 },
  ANTON: { family: anton.style.fontFamily, weight: 400 },
  RUSSO: { family: russo.style.fontFamily, weight: 400 },
  BLACK_OPS: { family: blackOps.style.fontFamily, weight: 400 },
  TEKO: { family: teko.style.fontFamily, weight: 600 },
  ARIAL_BLACK: { family: '"Arial Black", Arial, sans-serif', weight: 900 },
};

/** Canvas font string for a letter height (in canvas pixels). */
export function canvasFont(font: LetteringFont, pixelSize: number) {
  const { family, weight } = LETTERING_FONT_CSS[font];
  return `${weight} ${pixelSize}px ${family}`;
}

/** Wait until a font can be drawn on canvas (fonts load lazily in the browser). */
export async function ensureFontLoaded(font: LetteringFont) {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await document.fonts.load(canvasFont(font, 40), "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  } catch {
    // Fall back to whatever is available.
  }
}
