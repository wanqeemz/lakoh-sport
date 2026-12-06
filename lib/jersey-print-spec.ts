// SPESIFIKASI CETAKAN: tukar kedudukan logo kepada ukuran sebenar (cm) untuk kilang cetakan.
import {
  PANEL_ZONES,
  PIECE,
  ZONE_SPECS,
  zoneDecalScale,
  type ZoneSpec,
} from "@/components/jersey/jersey-zones";
import { ZONE_INFO, type CustomJerseyZone } from "@/lib/custom-jersey";

/**
 * Turns a saved custom-jersey design (zones + slider values) into print
 * instructions in centimetres for the production job sheet.
 *
 * Measurements come from the 3D model, scaled to a standard size M jersey
 * (~51 cm across the chest, ~74 cm long). They are estimates: scale them for
 * other sizes and check against the printed preview.
 */

/** Centimetres per 3D-model unit, calibrated to a standard size M jersey. */
export const CM_PER_UNIT = 2.0;
export const REFERENCE_SIZE = "M";

// Reference points on the model (model units).
const FRONT_NECKLINE_Y = 34.5; // bottom of the V-neck, front centre
const BACK_NECKLINE_Y = 38.9; // back collar, centre
const SHOULDER_Y = 32; // top of the sleeve

// Approximate flat panel sizes (cm) for full designs.
const PANEL_SIZE_CM: Record<keyof typeof PANEL_ZONES, { width: number; height: number; label: string }> = {
  FRONT_FULL: { width: 51, height: 74, label: "whole front panel" },
  BACK_FULL: { width: 51, height: 74, label: "whole back panel" },
  SLEEVES_FULL: { width: 44, height: 30, label: "each sleeve (both sleeves)" },
};

const cm = (units: number) => Math.round(units * CM_PER_UNIT * 10) / 10;
const fmt = (value: number) => `${Math.abs(value).toFixed(1).replace(/\.0$/, "")} cm`;

export type PrintPlacement = {
  zone: string;
  label: string;
  fileUrl: string;
  originalName: string;
  pixels: string;
  printSize: string;
  position: string;
  /** Warn when the image is too small to print sharply at this size (~150 dpi). */
  lowResolution: boolean;
};

type SavedPlacement = {
  zone: string;
  fileUrl: string;
  originalName: string;
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
};

/** Where a spot zone's centre ends up after the sliders, in model units. */
function spotCentre(spec: ZoneSpec, offsetX: number, offsetY: number) {
  const [ox, oy, oz] = spec.origin;
  const [, rotY] = spec.rotation;
  // Image "right" direction on the shirt for this zone (rotation about Y only).
  const right = { x: Math.cos(rotY), z: -Math.sin(rotY) };
  return {
    x: ox + right.x * offsetX * spec.travel[0],
    y: oy + offsetY * spec.travel[1],
    z: oz + right.z * offsetX * spec.travel[0],
  };
}

function spotPosition(zone: CustomJerseyZone, spec: ZoneSpec, offsetX: number, offsetY: number) {
  const centre = spotCentre(spec, offsetX, offsetY);
  const parts: string[] = [];

  if (zone === "SLEEVE_LEFT" || zone === "SLEEVE_RIGHT") {
    parts.push(`centre ${fmt(cm(SHOULDER_Y - centre.y))} below the shoulder, on the outer sleeve`);
    const forward = cm(centre.z - spec.origin[2]);
    if (Math.abs(forward) >= 0.5) parts.push(`${fmt(forward)} towards the ${forward > 0 ? "front" : "back"}`);
    return parts.join(", ");
  }

  const back = spec.piece === PIECE.BACK;
  const neckline = back ? BACK_NECKLINE_Y : FRONT_NECKLINE_Y;
  parts.push(`centre ${fmt(cm(neckline - centre.y))} below the ${back ? "back collar" : "front neckline"}`);

  // +x is the wearer's left.
  const side = cm(centre.x);
  if (Math.abs(side) < 0.5) parts.push("on the centre line");
  else parts.push(`${fmt(side)} to the wearer's ${side > 0 ? "left" : "right"} of centre`);

  return parts.join(", ");
}

/** Print instructions for every uploaded image on a design. */
// Senarai kedudukan cetakan setiap logo dalam cm.
export function printPlacements(placements: SavedPlacement[]): PrintPlacement[] {
  return placements.map((placement) => {
    const zone = placement.zone as CustomJerseyZone;
    const label = ZONE_INFO[zone]?.label ?? placement.zone;
    const aspect = placement.width / Math.max(1, placement.height);
    const pixels = `${placement.width} × ${placement.height} px`;

    if (zone in PANEL_ZONES) {
      const panel = PANEL_SIZE_CM[zone as keyof typeof PANEL_ZONES];
      const zoom = Math.round(placement.scale * 100);
      const moved: string[] = [];
      const dx = placement.offsetX * 0.35 * panel.width;
      const dy = placement.offsetY * 0.35 * panel.height;
      if (Math.abs(dx) >= 1) moved.push(`${fmt(dx)} ${dx > 0 ? "right" : "left"}`);
      if (Math.abs(dy) >= 1) moved.push(`${fmt(dy)} ${dy > 0 ? "up" : "down"}`);
      // Cover fit: the image fills the panel, so its printed width/height is at least the panel's.
      const panelAspect = panel.width / panel.height;
      const printWidth = (aspect > panelAspect ? panel.height * aspect : panel.width) * placement.scale;
      return {
        zone: placement.zone,
        label,
        fileUrl: placement.fileUrl,
        originalName: placement.originalName,
        pixels,
        printSize: `Fills ${panel.label} (~${panel.width} × ${panel.height} cm), zoom ${zoom}%`,
        position: moved.length ? `Edge to edge, artwork shifted ${moved.join(" and ")}` : "Edge to edge, artwork centred",
        lowResolution: placement.width / (printWidth / 2.54) < 100,
      };
    }

    const spec = ZONE_SPECS[zone as keyof typeof ZONE_SPECS];
    const [w, h] = zoneDecalScale(spec, aspect, placement.scale);
    const widthCm = cm(w);
    return {
      zone: placement.zone,
      label,
      fileUrl: placement.fileUrl,
      originalName: placement.originalName,
      pixels,
      printSize: `${fmt(widthCm)} × ${fmt(cm(h))}`,
      position: spotPosition(zone, spec, placement.offsetX, placement.offsetY),
      lowResolution: placement.width / (widthCm / 2.54) < 150,
    };
  });
}

/** Player name and number on the back (fixed positions). */
// Spesifikasi nama dan nombor pemain.
export function nameNumberSpec() {
  const name = ZONE_SPECS.NAME;
  const number = ZONE_SPECS.NUMBER;
  return {
    name: {
      size: `up to ${fmt(cm(name.width))} wide × ${fmt(cm(name.height))} high`,
      position: `centre ${fmt(cm(BACK_NECKLINE_Y - name.origin[1]))} below the back collar, on the centre line`,
    },
    number: {
      size: `${fmt(cm(number.height))} high`,
      position: `centre ${fmt(cm(BACK_NECKLINE_Y - number.origin[1]))} below the back collar, on the centre line`,
    },
    font: "Arial Black (heavy sans-serif), UPPERCASE",
  };
}
