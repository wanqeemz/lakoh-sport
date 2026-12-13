"use client";
// Daftar plugin GSAP (pustaka animasi).

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// One place that registers the plugins (safe to import from many components).
if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };
