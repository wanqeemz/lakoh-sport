// Alamat laman web (untuk sitemap, SEO dan pautan).
/**
 * The store's public address (no trailing slash), for share previews, the
 * sitemap and robots.txt. Set NEXT_PUBLIC_SITE_URL when the site goes live,
 * e.g. https://lakohsport.com.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
