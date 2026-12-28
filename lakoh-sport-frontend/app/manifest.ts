// MANIFEST PWA: nama aplikasi, ikon dan warna supaya laman web boleh dipasang seperti app.
import type { MetadataRoute } from "next";

/** Brand navy, as in the app icon. */
const APP_BACKGROUND = "#0b1220";

/**
 * Web app manifest: lets customers install Lakoh Sport on their phone or
 * computer (own window and home screen icon). Served at /manifest.webmanifest.
 */
/**
 * FUNGSI: manifest (PWA)
 * APA: Fail /manifest.webmanifest yang membolehkan laman "dipasang" seperti aplikasi di telefon atau komputer:
 *   nama, ikon, warna, halaman mula, dan mod standalone (tanpa bar alamat pelayar).
 *   shortcuts: pintasan bila ikon aplikasi ditekan lama (Shop, Design a jersey, Book a pitch, My orders).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Lakoh Sport",
    short_name: "Lakoh Sport",
    description: "Shop jerseys, design your own team kit in 3D, and book a football pitch with Lakoh Sport.",
    lang: "en-MY",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: APP_BACKGROUND,
    theme_color: APP_BACKGROUND,
    categories: ["shopping", "sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon (Android, desktop) for these.
    shortcuts: [
      { name: "Shop", short_name: "Shop", url: "/products", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Design a jersey", short_name: "Customize", url: "/jersey-designer", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Book a pitch", short_name: "Book", url: "/facilities", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My orders", short_name: "Orders", url: "/profile/orders", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
