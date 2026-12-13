"use client";
// Muat komponen PWA hanya di pelayar (bukan di server).

import dynamic from "next/dynamic";

/**
 * The PWA pieces render in the browser only: what they show depends on the
 * browser (install offer, connection), so they never take part in hydration.
 */
export const PwaProvider = dynamic(() => import("./pwa").then((mod) => mod.PwaProvider), { ssr: false });
export const InstallAppButton = dynamic(() => import("./pwa").then((mod) => mod.InstallAppButton), { ssr: false });
