"use client";

import { useEffect, useRef } from "react";

/**
 * A soft lime glow that follows the mouse on the store.
 * Only for a real mouse (no touch screens) and never when the visitor asks for reduced motion.
 */
export function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const glow = ref.current;
    if (!glow) return;
    const fineHover = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    let x = 0;
    let y = 0;
    let listening = false;

    const paint = () => {
      frame = 0;
      glow.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      glow.style.opacity = "1";
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const hide = () => {
      glow.style.opacity = "0";
    };

    const update = () => {
      const on = fineHover.matches && !reduced.matches;
      if (on && !listening) {
        window.addEventListener("pointermove", move, { passive: true });
        document.documentElement.addEventListener("pointerleave", hide);
        window.addEventListener("blur", hide);
        listening = true;
      } else if (!on && listening) {
        window.removeEventListener("pointermove", move);
        document.documentElement.removeEventListener("pointerleave", hide);
        window.removeEventListener("blur", hide);
        listening = false;
        hide();
      }
    };

    update();
    fineHover.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      fineHover.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-30 size-[520px] rounded-full opacity-0 transition-opacity duration-500 [background:radial-gradient(circle,color-mix(in_oklch,var(--brand-strong)_12%,transparent)_0%,transparent_65%)] will-change-transform dark:[background:radial-gradient(circle,color-mix(in_oklch,var(--brand)_13%,transparent)_0%,transparent_65%)]"
    />
  );
}
