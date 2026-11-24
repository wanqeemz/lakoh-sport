"use client";

import { useEffect, useRef } from "react";

const INTERACTIVE = "a, button, [role='button'], input, select, textarea, label, summary";

/**
 * A small lime dot on the mouse with a ring that trails behind it and grows over links and buttons.
 * Only for a real mouse (no touch screens) and never when the visitor asks for reduced motion.
 */
export function CursorGlow() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;
    const fineHover = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    let x = 0;
    let y = 0;
    let ringX = 0;
    let ringY = 0;
    let started = false;
    let listening = false;

    const place = (element: HTMLElement, left: number, top: number) => {
      element.style.transform = `translate3d(${left}px, ${top}px, 0) translate(-50%, -50%)`;
    };
    const tick = () => {
      ringX += (x - ringX) * 0.2;
      ringY += (y - ringY) * 0.2;
      place(dot, x, y);
      place(ring, ringX, ringY);
      frame = Math.abs(x - ringX) + Math.abs(y - ringY) > 0.3 ? requestAnimationFrame(tick) : 0;
    };
    const show = (visible: boolean) => {
      dot.style.opacity = visible ? "1" : "0";
      ring.style.opacity = visible ? "1" : "0";
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      if (!started) {
        ringX = x;
        ringY = y;
        started = true;
      }
      const target = event.target instanceof Element ? event.target : null;
      ring.dataset.hover = target?.closest(INTERACTIVE) ? "true" : "false";
      show(true);
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const down = () => (ring.dataset.down = "true");
    const up = () => (ring.dataset.down = "false");
    const hide = () => show(false);

    const events: [EventTarget, string, EventListener][] = [
      [window, "pointermove", move as EventListener],
      [window, "pointerdown", down],
      [window, "pointerup", up],
      [window, "blur", hide],
      [document.documentElement, "pointerleave", hide],
    ];
    const update = () => {
      const on = fineHover.matches && !reduced.matches;
      if (on === listening) return;
      for (const [target, name, handler] of events) {
        if (on) target.addEventListener(name, handler, { passive: true });
        else target.removeEventListener(name, handler);
      }
      listening = on;
      if (!on) hide();
    };

    update();
    fineHover.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      fineHover.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
      for (const [target, name, handler] of events) target.removeEventListener(name, handler);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      <div
        ref={ringRef}
        data-hover="false"
        data-down="false"
        className="absolute top-0 left-0 size-8 rounded-full border-[1.5px] border-brand-strong/70 opacity-0 transition-[opacity,width,height,background-color,border-color] duration-200 will-change-transform data-[down=true]:size-6 data-[hover=true]:size-12 data-[hover=true]:border-brand-strong data-[hover=true]:bg-brand/10 dark:border-brand/60 dark:data-[hover=true]:border-brand"
      />
      <div
        ref={dotRef}
        className="absolute top-0 left-0 size-1.5 rounded-full bg-brand-strong opacity-0 transition-opacity duration-200 will-change-transform dark:bg-brand"
      />
    </div>
  );
}
