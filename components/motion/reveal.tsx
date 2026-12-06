"use client";
// Komponen animasi muncul untuk satu blok kandungan.

import { useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";
import type React from "react";

import { gsap } from "@/components/motion/gsap";

/**
 * Fades its content up into place the first time it scrolls into view (GSAP
 * ScrollTrigger). With `stagger`, the children matching that selector come in
 * one after another (e.g. the cards of a grid). Nothing moves for people who
 * chose "reduce motion", and the content is always there without JavaScript.
 *
 * Put it around content that is already loaded (inside the component that
 * renders the data), or pass `watch` so new items are animated when they arrive.
 */
export function Reveal({
  children,
  as: Tag = "div",
  className,
  stagger,
  y = 32,
  delay = 0,
  watch,
  ...rest
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** CSS selector of the children to bring in one by one. */
  stagger?: string;
  /** Distance (px) it rises from. */
  y?: number;
  delay?: number;
  /** Animate again when this changes (e.g. the number of loaded items). */
  watch?: unknown;
} & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const targets = stagger ? Array.from(element.querySelectorAll(stagger)) : [element];
      if (!targets.length) return;
      gsap.from(targets, {
        autoAlpha: 0,
        y,
        duration: 0.9,
        ease: "power3.out",
        delay,
        stagger: stagger ? 0.09 : 0,
        clearProps: "transform,opacity,visibility",
        scrollTrigger: { trigger: element, start: "top 88%", once: true },
      });
    });
    return () => media.revert();
  }, [stagger, y, delay, watch]);

  // Any tag (div, section, ul…); typed as a div for the ref.
  const Element = Tag as "div";
  return (
    <Element ref={ref as React.Ref<HTMLDivElement>} className={className} data-reveal-managed="" {...rest}>
      {children}
    </Element>
  );
}
