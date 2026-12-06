// sitemap.xml: senarai halaman awam untuk enjin carian.
import type { MetadataRoute } from "next";

import { getProducts, type Product } from "@/lib/api/products";
import { SITE_URL } from "@/lib/site";

// Rebuilt at most once an hour, so new products show up without a deploy.
export const revalidate = 3600;

/** sitemap.xml: the main store pages and every product in the shop. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/customize-jersey`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/jersey-designer`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/facilities`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
  const products: Product[] = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const result = await getProducts({ page, limit: 50 }, { cache: "force-cache", next: { revalidate: 3600 } });
      products.push(...result.data);
      if (page >= (result.pagination?.totalPages ?? 1)) break;
    }
  } catch {
    // API not reachable: the main pages are still listed.
  }
  return [
    ...pages,
    ...products.map((product) => ({
      url: `${SITE_URL}/products/${product.id}`,
      lastModified: product.updatedAt ? new Date(product.updatedAt) : undefined,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
