"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { MotionConfig } from "motion/react";

import { gsap, ScrollTrigger } from "@/components/motion/gsap";

let lenis: Lenis | null = null;

/** The page's Lenis instance (null on pages without smooth scrolling, e.g. the office). */
export const getLenis = () => lenis;

/**
 * Store pages: smooth scrolling (Lenis) driven by GSAP's ticker, so scroll
 * animations (ScrollTrigger) stay in step with it. Things that scroll by
 * themselves (chat, sheets, dialogs, the artwork editor) and the 3D view keep
 * their own native scrolling / zoom. Turned off for "reduce motion".
 * Motion's animations follow the same setting.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    const instance = new Lenis({
      duration: 1.1,
      // Anchor links (#reviews, #collection…) scroll smoothly; sections set their own scroll-margin for the header.
      anchors: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
      // The 3D view zooms with the wheel; dialogs, sheets and marked areas scroll natively.
      prevent: (node) => node.tagName === "CANVAS" || node.hasAttribute?.("data-lenis-prevent") || node.getAttribute?.("role") === "dialog",
    });
    lenis = instance;
    instance.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => instance.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // A modal dialog or sheet (cart, confirmations) is open: the page behind stays put.
    // The chat panel floats beside the page (aria-modal="false"), so scrolling carries on.
    const syncWithDialogs = () => {
      const open = document.querySelector('[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"]');
      if (open && !instance.isStopped) instance.stop();
      else if (!open && instance.isStopped) instance.start();
    };
    const observer = new MutationObserver(syncWithDialogs);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      gsap.ticker.remove(tick);
      instance.destroy();
      if (lenis === instance) lenis = null;
    };
  }, []);

  // New page: its height changed, and scroll animations measure again.
  useEffect(() => {
    lenis?.resize();
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
