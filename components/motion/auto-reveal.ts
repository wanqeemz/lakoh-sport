"use client";
// ANIMASI: kad dan bahagian halaman muncul perlahan apabila diskrol (GSAP).

import { gsap } from "@/components/motion/gsap";

/**
 * Page-wide entrance animations, so every page moves the same way without
 * wiring each one by hand:
 *  - cards and sections further down the page fade up as they scroll into view;
 *  - after moving to another page, or when content loads in (lists, tabs),
 *    what appears on screen fades in, one after another.
 * The first paint of a page is left alone (no flash of hidden content).
 *
 * Opt out with `data-reveal-skip` (on the element or a parent); parts that use
 * <Reveal> or their own Motion animation are left to it (`data-reveal-managed`).
 */

/** Cards: each one comes in by itself (a grid of them staggers). */
const CARDS = '[data-slot="card"], .bg-card.border, [data-reveal]';
/** Sections without cards inside come in as one block. */
const CONTAINERS = "section, article";
const BLOCKS = `${CARDS}, ${CONTAINERS}`;

/** Never animated: page chrome, floating layers, and opted-out or self-animated parts. */
const LEFT_ALONE =
  'header, footer, nav, aside, [data-sidebar], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"], [data-slot="toast-viewport"], [data-reveal-skip], [data-reveal-managed], [aria-hidden="true"]';

const SKIP_INSIDE = LEFT_ALONE;

/** React has taken over this element (hydrated or rendered on the client). Before that, its attributes must stay as the server sent them. */
const isLive = (element: Element) => Object.keys(element).some((key) => key.startsWith("__reactFiber"));

// Mula memerhati elemen dan animasikan apabila ia masuk ke skrin.
export function startAutoReveal() {
  const pending = new Set<HTMLElement>();
  // Blocks already looked at (kept off the DOM so server HTML isn't changed).
  const done = new WeakSet<Element>();
  // Server-rendered blocks React hasn't hydrated yet (streamed / Suspense parts): looked at once it has.
  const notLive = new Map<HTMLElement, number>(); // block → when first seen
  let liveTimer = 0;
  let firstPaint = true;

  // Below the fold: waits hidden, then rises in as it enters (batched so a row of cards staggers).
  const io = new IntersectionObserver(
    (entries) => {
      const entering = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target as HTMLElement)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      if (!entering.length) return;
      entering.forEach((element) => {
        io.unobserve(element);
        pending.delete(element);
      });
      gsap.to(entering, {
        autoAlpha: 1,
        y: 0,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.08,
        overwrite: true,
        clearProps: "transform,opacity,visibility",
      });
    },
    { rootMargin: "0px 0px -40px 0px", threshold: 0 }
  );

  /** The outermost blocks in (and including) a newly added node. */
  function blocksIn(root: Element): HTMLElement[] {
    const found: HTMLElement[] = [];
    const consider = (element: Element) => {
      if (!(element instanceof HTMLElement) || done.has(element)) return;
      if (element.closest(SKIP_INSIDE)) return;
      // A card inside a card moves with the outer one.
      if (element.parentElement?.closest(CARDS)) return;
      if (!element.matches(CARDS)) {
        // A section with cards lets its cards come in one by one instead.
        if (element.querySelector(CARDS)) return;
        // A section inside a card-less section moves with the outer one.
        for (let up = element.parentElement?.closest(CONTAINERS); up; up = up.parentElement?.closest(CONTAINERS)) {
          if (!up.querySelector(CARDS)) return;
        }
      }
      // A block that contains its own animations is left to them.
      if (element.querySelector("[data-reveal-managed], [data-reveal-skip]")) return;
      found.push(element);
    };
    if (root.matches(BLOCKS)) consider(root);
    else root.querySelectorAll(BLOCKS).forEach(consider);
    return found;
  }

  /** Once hydrated, server-rendered blocks are treated as part of the first paint. */
  function checkLive() {
    liveTimer = 0;
    const now = Date.now();
    const ready: HTMLElement[] = [];
    for (const [element, since] of notLive) {
      if (!element.isConnected || isLive(element)) ready.push(element);
      else if (now - since > 15000) { notLive.delete(element); done.add(element); } // never taken over by React: leave it as it is
    }
    ready.forEach((element) => notLive.delete(element));
    const wasFirst = firstPaint;
    firstPaint = true;
    handle(ready.filter((element) => element.isConnected));
    firstPaint = wasFirst;
    if (notLive.size) liveTimer = window.setTimeout(checkLive, 250);
  }

  function handle(blocks: HTMLElement[]) {
    const viewport = window.innerHeight;
    const onScreen: HTMLElement[] = [];
    for (const element of blocks) {
      if (!isLive(element)) {
        if (!notLive.has(element)) notLive.set(element, Date.now());
        if (!liveTimer) liveTimer = window.setTimeout(checkLive, 250);
        continue;
      }
      done.add(element);
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) continue; // hidden for now (closed tab, collapsed)
      if (box.top >= viewport - 40) {
        // Further down: hidden until it scrolls into view.
        gsap.set(element, { autoAlpha: 0, y: 36 });
        pending.add(element);
        io.observe(element);
      } else if (!firstPaint && box.bottom > 0) {
        onScreen.push(element);
      }
    }
    if (onScreen.length) {
      gsap.from(onScreen, {
        autoAlpha: 0,
        y: 18,
        duration: 0.6,
        ease: "power2.out",
        stagger: 0.06,
        clearProps: "transform,opacity,visibility",
      });
    }
  }

  // The page as first painted: only what's below the fold waits for its turn.
  handle(blocksIn(document.body));
  firstPaint = false;

  // Content added later (another page, loaded lists): handled before it's painted.
  const observer = new MutationObserver((mutations) => {
    const blocks: HTMLElement[] = [];
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof Element && node.isConnected) blocks.push(...blocksIn(node));
      });
    }
    if (blocks.length) handle([...new Set(blocks)]);
    // Blocks removed before they were shown.
    for (const element of pending) {
      if (!element.isConnected) {
        io.unobserve(element);
        pending.delete(element);
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    io.disconnect();
    window.clearTimeout(liveTimer);
    notLive.clear();
    // Nothing stays hidden if the animations stop.
    if (pending.size) gsap.set([...pending], { clearProps: "transform,opacity,visibility" });
    pending.clear();
  };
}
