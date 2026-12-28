// TETAPAN NEXT.JS: redirect halaman lama, proksi API, header keselamatan dan sumber gambar.
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker: build a self-contained server (server.js) with only the files it needs.
  output: "standalone",
  // Don't advertise the framework in every response.
  poweredByHeader: false,
  // My Orders and My Bookings live in the account area now. The query string is kept,
  // so payment returns (/bookings?returned=1&bookingId=…) still verify the payment.
  // Halaman lama yang dialihkan ke halaman baru.
  async redirects() {
    return [
      { source: "/orders", destination: "/profile/orders", permanent: false },
      { source: "/bookings", destination: "/profile/bookings", permanent: false },
      { source: "/shop", destination: "/products", permanent: false },
      // The old customer dashboard was replaced by My Account.
      { source: "/dashboard", destination: "/profile", permanent: false },
      { source: "/orders_old", destination: "/profile/orders", permanent: false },
    ];
  },
  // Testing through one tunnel (e.g. on a phone): with API_PROXY_TARGET set
  // (http://localhost:5000), /api and /uploads are passed to the backend, so the
  // store and the API share one address. Off when it isn't set.
  // Hantar permintaan /api dan /uploads ke backend (port 5000).
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, "");
    if (!target) return [];
    return [
      { source: "/api/:path*", destination: `${target}/api/:path*` },
      { source: "/uploads/:path*", destination: `${target}/uploads/:path*` },
    ];
  },
  // PWA: the service worker is never cached, so updates reach phones at once.
  // Header keselamatan untuk semua halaman.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Other sites may not show these pages inside a frame (clickjacking).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          // Browsers that have seen the site once use HTTPS only (the site has no plain-HTTP pages).
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "5000",
        pathname: "/uploads/**",
      },
      // Uploads from the API this build talks to (a live domain, or a test tunnel).
      ...apiUploads(),
    ],
  },
};

// FUNGSI: apiUploads - alamat server API yang dibenarkan untuk gambar next/image (folder /uploads), daripada NEXT_PUBLIC_API_URL.
function apiUploads() {
  try {
    const api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "");
    if (api.hostname === "localhost") return [];
    return [
      {
        protocol: api.protocol.replace(":", "") as "http" | "https",
        hostname: api.hostname,
        ...(api.port ? { port: api.port } : {}),
        pathname: "/uploads/**",
      },
    ];
  } catch {
    return [];
  }
}

export default nextConfig;
