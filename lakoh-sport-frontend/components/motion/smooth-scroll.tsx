"use client";
// Skrol lancar untuk kedai (Lenis), dimatikan jika pengguna memilih kurang animasi.

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { MotionConfig } from "motion/react";

import { gsap, ScrollTrigger } from "@/components/motion/gsap";
import { startAutoReveal } from "@/components/motion/auto-reveal";

let lenis: Lenis | null = null;

/** The page's Lenis instance (null where smooth scrolling is off, e.g. print sheets). */
export const getLenis = () => lenis;

/** Pages without smooth scrolling or animations: printable sheets. */
const isPlainPage = (pathname: string) => pathname.startsWith("/print");

/** Open layers that hold the page still (modal dialogs, sheets, menus, select lists). */
const HOLDS_PAGE = '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"], [role="listbox"], [role="menu"]';

/**
 * Every page (store, sign-in pages and the office): smooth scrolling (Lenis)
 * driven by GSAP's ticker, so scroll animations (ScrollTrigger) stay in step.
 * Things that scroll by themselves (chat, sheets, dialogs, tables, the artwork
 * editor) and the 3D view keep their own native scrolling / zoom.
 * Cards and sections fade up as they come into view (see auto-reveal).
 * All of it is off for "reduce motion"; Motion's animations follow the same setting.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const plain = isPlainPage(pathname);

  useEffect(() => {
    if (plain) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stopReveal = reduce ? () => undefined : startAutoReveal();
    if (reduce) return stopReveal;

    const instance = new Lenis({
      duration: 1.1,
      // Anchor links (#reviews, #collection…) scroll smoothly; sections set their own scroll-margin for the header.
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
      // The 3D view zooms with the wheel; dialogs, sheets, menus and marked areas scroll natively.
      prevent: (node) =>
        node.tagName === "CANVAS" ||
        node.hasAttribute?.("data-lenis-prevent") ||
        ["dialog", "listbox", "menu"].includes(node.getAttribute?.("role") ?? ""),
    });
    lenis = instance;
    instance.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => instance.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // A modal dialog, sheet or menu is open: the page behind stays put.
    // The chat panel floats beside the page (aria-modal="false"), so scrolling carries on.
    const syncWithDialogs = () => {
      const open = document.querySelector(HOLDS_PAGE);
      if (open && !instance.isStopped) instance.stop();
      else if (!open && instance.isStopped) instance.start();
    };
    const observer = new MutationObserver(syncWithDialogs);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      stopReveal();
      gsap.ticker.remove(tick);
      instance.destroy();
      if (lenis === instance) lenis = null;
    };
  }, [plain]);

  // New page: its height changed, and scroll animations measure again.
  useEffect(() => {
    lenis?.resize();
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
