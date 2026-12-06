"use client";
// EDITOR TEMPLAT 2D: pelanggan seret, ubah saiz dan putar logo/tulisan pada corak jersi.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { printOrder, type DesignLayer, type JerseyDesign, type JerseyPiece } from "@/lib/jersey-design";
import { pieceAt, templatePiece, type JerseyTemplate } from "./jersey-template";
import { insideSafeZone, letteringBox, renderTemplate, type Player } from "./render-template";

/**
 * 2D template editor: the jersey's flat pattern pieces with the customer's
 * images and lettering. Click to select, drag to move, corner handles to
 * resize, the round handle to rotate. Dropping an image on another piece moves
 * it to that piece.
 */

export type EditorSelection = { type: "layer"; id: string } | { type: "piece"; piece: JerseyPiece } | null;

type TemplateEditorProps = {
  template: JerseyTemplate;
  design: JerseyDesign;
  images: Map<string, CanvasImageSource>;
  assetsVersion: number;
  player: Player;
  selection: EditorSelection;
  zoom: number;
  /** Show the centimetre grid and ruler. */
  showGrid: boolean;
  /** Show the print safe zone (red edge band, yellow safe line). */
  showSafeZone: boolean;
  onSelect: (selection: EditorSelection) => void;
  /** commit = false while dragging (no undo step), true when the gesture ends. */
  onChange: (design: JerseyDesign, commit: boolean) => void;
};

type Box = { x: number; y: number; w: number; h: number; rotation: number };

type Gesture =
  | { mode: "move"; id: string; dx: number; dy: number; moved: boolean }
  | { mode: "scale"; id: string; startDistance: number; start: DesignLayer }
  | { mode: "rotate"; id: string; startAngle: number; startRotation: number };

const HANDLE_PX = 9;
/** Dragging an item this close to a part's centre line (left–right) snaps it onto the line. */
const SNAP_CM = 1.5;
const SNAP_MIN_PX = 10;
const ROTATE_OFFSET_PX = 26;

function layerBox(layer: DesignLayer, design: JerseyDesign, player: Player): Box {
  if (layer.kind === "image") return { x: layer.x, y: layer.y, w: layer.w, h: layer.h, rotation: layer.rotation };
  const { w, h } = letteringBox(layer, design, player);
  return { x: layer.x, y: layer.y, w, h, rotation: layer.rotation };
}

/** Point in the layer's own (unrotated) frame, centred on the layer. */
function toLocal(box: Box, x: number, y: number) {
  const angle = (-box.rotation * Math.PI) / 180;
  const dx = x - box.x, dy = y - box.y;
  return { x: dx * Math.cos(angle) - dy * Math.sin(angle), y: dx * Math.sin(angle) + dy * Math.cos(angle) };
}

function fromLocal(box: Box, lx: number, ly: number) {
  const angle = (box.rotation * Math.PI) / 180;
  return { x: box.x + lx * Math.cos(angle) - ly * Math.sin(angle), y: box.y + lx * Math.sin(angle) + ly * Math.cos(angle) };
}

/** The item's corners and edge middles (to check it against the safe zone). */
function outlinePoints(box: Box) {
  const points: { x: number; y: number }[] = [];
  for (const [sx, sy] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) {
    points.push(fromLocal(box, (sx * box.w) / 2, (sy * box.h) / 2));
  }
  return points;
}

/** False when part of the item is outside the print safe zone of its part. */
// Semak sama ada lapisan dalam zon selamat.
export function layerInSafeZone(template: JerseyTemplate, layer: DesignLayer, design: JerseyDesign, player: Player) {
  return insideSafeZone(template, layer.piece, outlinePoints(layerBox(layer, design, player)));
}

function updateLayer(design: JerseyDesign, id: string, changes: Partial<DesignLayer>): JerseyDesign {
  return {
    ...design,
    layers: design.layers.map((layer) => (layer.id === id ? ({ ...layer, ...changes } as DesignLayer) : layer)),
  };
}

// Komponen editor.
export function TemplateEditor({
  template,
  design,
  images,
  assetsVersion,
  player,
  selection,
  zoom,
  showGrid,
  showSafeZone,
  onSelect,
  onChange,
}: TemplateEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  // While an item is held on a part's centre line: that line, to draw as a guide.
  const [centreGuide, setCentreGuide] = useState<{ x: number; y0: number; y1: number } | null>(null);
  const [containerWidth, setContainerWidth] = useState(600);

  // Fit the sheet to the container width (times zoom).
  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cssWidth = containerWidth * zoom;
  const cssScale = cssWidth / template.width; // CSS px per template unit
  const cssHeight = template.height * cssScale;

  const selectedLayer = selection?.type === "layer" ? design.layers.find((layer) => layer.id === selection.id) ?? null : null;
  const highlightPiece = selection?.type === "piece" ? selection.piece : selectedLayer?.piece ?? null;

  // Draw the sheet.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const s = cssScale * dpr;
      renderTemplate(ctx, {
        template,
        design,
        images,
        player,
        transform: [s, 0, 0, s, 0, 0],
        mode: "editor",
        highlightPiece,
        placeholders: true,
        grid: showGrid,
        safeZone: showSafeZone,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [template, design, images, assetsVersion, player, cssWidth, cssHeight, cssScale, highlightPiece, showGrid, showSafeZone]);

  const toTemplate = (event: PointerEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / cssScale, y: (event.clientY - rect.top) / cssScale };
  };

  // Mula seret / ubah saiz / putar apabila tetikus ditekan.
  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    const p = toTemplate(event);
    const handle = HANDLE_PX / cssScale;

    // 1. Handles of the selected layer.
    if (selectedLayer) {
      const box = layerBox(selectedLayer, design, player);
      const rotateHandle = fromLocal(box, 0, -box.h / 2 - ROTATE_OFFSET_PX / cssScale);
      if (Math.hypot(p.x - rotateHandle.x, p.y - rotateHandle.y) <= handle * 1.3) {
        gesture.current = {
          mode: "rotate",
          id: selectedLayer.id,
          startAngle: Math.atan2(p.y - box.y, p.x - box.x),
          startRotation: selectedLayer.rotation,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const corner = fromLocal(box, (sx * box.w) / 2, (sy * box.h) / 2);
        if (Math.hypot(p.x - corner.x, p.y - corner.y) <= handle * 1.3) {
          gesture.current = {
            mode: "scale",
            id: selectedLayer.id,
            startDistance: Math.max(0.01, Math.hypot(p.x - box.x, p.y - box.y)),
            start: selectedLayer,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          return;
        }
      }
    }

    // 2. Layers, top first (names and numbers are always on top).
    const ordered = printOrder(design.layers);
    for (let i = ordered.length - 1; i >= 0; i--) {
      const layer = ordered[i];
      const box = layerBox(layer, design, player);
      const local = toLocal(box, p.x, p.y);
      if (Math.abs(local.x) <= box.w / 2 && Math.abs(local.y) <= box.h / 2) {
        onSelect({ type: "layer", id: layer.id });
        gesture.current = { mode: "move", id: layer.id, dx: p.x - layer.x, dy: p.y - layer.y, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
    }

    // 3. A piece (to change its colour or add images), or nothing.
    const piece = pieceAt(template, p.x, p.y);
    onSelect(piece ? { type: "piece", piece } : null);
  }

  // Gerakkan lapisan semasa tetikus bergerak.
  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const current = gesture.current;
    if (!current) return;
    const p = toTemplate(event);
    const layer = design.layers.find((item) => item.id === current.id);
    if (!layer) return;

    if (current.mode === "move") {
      current.moved = true;
      let x = p.x - current.dx;
      const y = p.y - current.dy;
      // Centred left–right is the usual spot: snap onto the part's centre line when close
      // (hold Alt to place freely). Up and down stay where the customer puts it.
      const key = pieceAt(template, x, y) ?? layer.piece;
      const part = templatePiece(template, key);
      const snap = Math.max(SNAP_CM / template.cmPerUnit, SNAP_MIN_PX / cssScale);
      if (!event.altKey && Math.abs(x - part.center.x) <= snap) {
        x = part.center.x;
        setCentreGuide({ x, y0: part.bbox.y0, y1: part.bbox.y1 });
      } else if (centreGuide) {
        setCentreGuide(null);
      }
      onChange(updateLayer(design, layer.id, { x, y }), false);
    } else if (current.mode === "scale") {
      const factor = Math.max(0.05, Math.hypot(p.x - layer.x, p.y - layer.y) / current.startDistance);
      const start = current.start;
      if (start.kind === "image") {
        const w = Math.min(300, Math.max(0.5, start.w * factor));
        onChange(updateLayer(design, layer.id, { w, h: (w * start.h) / start.w }), false);
      } else {
        onChange(updateLayer(design, layer.id, { size: Math.min(60, Math.max(0.5, start.size * factor)) }), false);
      }
    } else {
      const angle = Math.atan2(p.y - layer.y, p.x - layer.x);
      let rotation = current.startRotation + ((angle - current.startAngle) * 180) / Math.PI;
      rotation = ((rotation % 360) + 540) % 360 - 180; // -180..180
      if (event.shiftKey) rotation = Math.round(rotation / 15) * 15;
      else {
        const nearest = Math.round(rotation / 90) * 90;
        if (Math.abs(rotation - nearest) < 4) rotation = nearest; // snap to straight
      }
      onChange(updateLayer(design, layer.id, { rotation: Math.round(rotation * 10) / 10 }), false);
    }
  }

  // Tamat seret.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const current = gesture.current;
    gesture.current = null;
    setCentreGuide(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!current) return;
    const layer = design.layers.find((item) => item.id === current.id);
    if (!layer) return;
    if (current.mode === "move" && !current.moved) return; // just a click

    // Dropped onto another piece? Move it there (names stay on the back).
    let next = design;
    if (current.mode === "move") {
      const target = pieceAt(template, layer.x, layer.y);
      const allowed =
        target &&
        target !== layer.piece &&
        (layer.kind === "image" || (layer.kind === "number" && (target === "FRONT" || target === "BACK")));
      if (allowed) next = updateLayer(design, layer.id, { piece: target } as Partial<DesignLayer>);
    }
    onChange(next, true);
  }

  // Kawalan papan kekunci (anak panah, Delete).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!selectedLayer) return;
    const step = event.shiftKey ? 1 : 0.2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      onChange(updateLayer(design, selectedLayer.id, { x: selectedLayer.x + dx, y: selectedLayer.y + dy }), true);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onChange({ ...design, layers: design.layers.filter((layer) => layer.id !== selectedLayer.id) }, true);
      onSelect({ type: "piece", piece: selectedLayer.piece });
    }
  }

  // Selection frame + handles (in template units, sized in screen pixels).
  const handle = HANDLE_PX / cssScale;
  let overlay = null;
  if (selectedLayer) {
    const box = layerBox(selectedLayer, design, player);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => fromLocal(box, (sx * box.w) / 2, (sy * box.h) / 2));
    const top = fromLocal(box, 0, -box.h / 2);
    const rotate = fromLocal(box, 0, -box.h / 2 - ROTATE_OFFSET_PX / cssScale);
    const stroke = 1.5 / cssScale;
    const cm = (units: number) => (units * template.cmPerUnit).toFixed(1).replace(/.0$/, "");
    const topLeft = corners.reduce((best, c) => (c.y < best.y || (c.y === best.y && c.x < best.x) ? c : best), corners[0]);
    overlay = (
      <g>
        {/* Real size of the selected item. */}
        <text
          x={topLeft.x}
          y={topLeft.y - 6 / cssScale}
          fontSize={11 / cssScale}
          fontWeight={600}
          fill="#38bdf8"
          stroke="#0f172a"
          strokeWidth={3 / cssScale}
          paintOrder="stroke"
          style={{ pointerEvents: "none" }}
        >
          {cm(box.w)} × {cm(box.h)} cm
        </text>
        <polygon points={corners.map((c) => `${c.x},${c.y}`).join(" ")} fill="none" stroke="#38bdf8" strokeWidth={stroke} />
        <line x1={top.x} y1={top.y} x2={rotate.x} y2={rotate.y} stroke="#38bdf8" strokeWidth={stroke} />
        <circle cx={rotate.x} cy={rotate.y} r={handle * 0.75} fill="#fff" stroke="#38bdf8" strokeWidth={stroke} style={{ cursor: "grab" }} />
        {corners.map((c, index) => (
          <rect
            key={index}
            x={c.x - handle / 2}
            y={c.y - handle / 2}
            width={handle}
            height={handle}
            fill="#fff"
            stroke="#38bdf8"
            strokeWidth={stroke}
            style={{ cursor: index % 2 === 0 ? "nwse-resize" : "nesw-resize" }}
          />
        ))}
      </g>
    );
  }

  return (
    <div ref={containerRef} className="w-full">
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="max-h-[70vh] overflow-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Jersey template editor"
      >
        {/* Zoomed out below 100%: the sheet sits in the middle with space around it. */}
        <div className="relative mx-auto" style={{ width: cssWidth, height: cssHeight }}>
          <canvas ref={canvasRef} style={{ width: cssWidth, height: cssHeight }} className="block" />
          <svg
            className="absolute inset-0 touch-none select-none"
            width={cssWidth}
            height={cssHeight}
            viewBox={`0 0 ${template.width} ${template.height}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ cursor: selectedLayer ? "move" : "default" }}
          >
            {centreGuide && (
              <line
                x1={centreGuide.x}
                x2={centreGuide.x}
                y1={centreGuide.y0}
                y2={centreGuide.y1}
                stroke="#e879f9"
                strokeWidth={1.5 / cssScale}
                strokeDasharray={`${6 / cssScale} ${4 / cssScale}`}
                style={{ pointerEvents: "none" }}
              />
            )}
            {overlay}
          </svg>
        </div>
      </div>
    </div>
  );
}
