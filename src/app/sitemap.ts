import type { MetadataRoute } from "next";
import seoMapData from "@/lib/seo-redirects-map.json";
import { LEGAL_PAGES } from "@/lib/legal-pages";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic"; // sin acceso a la BD en el build

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://example.com";
  const seoMap = seoMapData as {
    productsById: Record<string, string>;
    categoriesById: Record<string, string>;
  };

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
  ];

  for (const slug of Object.keys(LEGAL_PAGES)) {
    entries.push({
      url: `${baseUrl}/info/${slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }

  // Además del mapa heredado, las categorías y productos activos creados en v2 (p. ej. desde Agentes MAX)
  const [dbCats, dbProducts] = await Promise.all([
    prisma.category.findMany({ where: { active: true, levelDepth: { gt: 1 } }, select: { slug: true } }).catch(() => []),
    prisma.product.findMany({ where: { active: true }, select: { slug: true } }).catch(() => []),
  ]);
  const catSlugs = new Set([...Object.values(seoMap.categoriesById), ...dbCats.map((c) => c.slug)]);
  const productSlugs = new Set([...Object.values(seoMap.productsById), ...dbProducts.map((p) => p.slug)]);

  for (const slug of catSlugs) {
    entries.push({
      url: `${baseUrl}/categoria/${slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  for (const slug of productSlugs) {
    entries.push({
      url: `${baseUrl}/producto/${slug}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    });
  }

  return entries;
}
