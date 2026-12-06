// robots.txt: beritahu enjin carian halaman mana yang boleh diindeks.
import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

/** robots.txt: the store is open to search engines; account, checkout, office and print pages are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/office", "/admin", "/print", "/profile", "/checkout", "/cart", "/payment", "/orders", "/designs/shared", "/offline"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
