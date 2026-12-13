import React from "react";
import { PromoBanner } from "@/components/PromoBanner";
import { promotionForCategories } from "@/lib/promotions";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { cardPrices, type CardPrice } from "@/lib/discounts";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { CategoryCatalogClient } from "@/components/CategoryCatalogClient";
import { htmlToSafeParagraphs } from "@/lib/security";
import { getCategoryUrl } from "@/lib/urls";
import { resolveAttributeIcon } from "@/lib/pokemon-icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const decodedSlug = decodeURIComponent(params.slug).replace(/[\)\,\.\;\:\!\?]+$/, "");
  const category = await prisma.category.findUnique({
    where: { slug: decodedSlug },
  });
  if (!category) {
    return { title: "Categoría no encontrada | Easy Shop" };
  }
  const cleanDesc =
    category.metaDescription ||
    htmlToSafeParagraphs(category.description)[0] ||
    `Compra ${category.name} al mejor precio en Easy Shop.`;
  return {
    title: category.metaTitle || `${category.name} | Easy Shop`,
    description: cleanDesc,
    alternates: {
      canonical: getCategoryUrl(category),
    },
    openGraph: {
      title: category.metaTitle || `${category.name} | Easy Shop`,
      description: cleanDesc,
      url: getCategoryUrl(category),
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: category.metaTitle || `${category.name} | Easy Shop`,
      description: cleanDesc,
    },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams?: { personaje?: string };
}) {
  const csrfToken = getOrCreateCsrfToken();
  const rawDecoded = decodeURIComponent(params.slug);
  const decodedSlug = rawDecoded.replace(/[\)\,\.\;\:\!\?]+$/, "");
  if (rawDecoded !== decodedSlug) {
    permanentRedirect(`/categoria/${decodedSlug}`);
  }
  const selectedCharacter = (searchParams?.personaje || "").trim();

  const category = await prisma.category.findUnique({
    where: { slug: decodedSlug },
    include: {
      parent: true,
      children: {
        where: { active: true },
        orderBy: { position: "asc" },
        include: {
          children: {
            where: { active: true },
            orderBy: { position: "asc" },
          },
        },
      },
    },
  });

  if (!category) {
    const legacyMatch = decodedSlug.match(/^(\d+)-(.+)$/);
    const cleanCandidate = legacyMatch ? legacyMatch[2] : decodedSlug;
    const legacyIdNum = legacyMatch ? Number(legacyMatch[1]) : Number(decodedSlug);

    const byLegacyOrClean = await prisma.category.findFirst({
      where: {
        OR: [
          ...(Number.isInteger(legacyIdNum) && legacyIdNum > 0
            ? [{ legacyId: legacyIdNum }]
            : []),
          { slug: cleanCandidate },
        ],
      },
      select: { slug: true },
    });

    if (byLegacyOrClean) {
      permanentRedirect(getCategoryUrl(byLegacyOrClean));
    }
    notFound();
  }

  const navCategories = await prisma.category.findMany({
    where: { active: true, levelDepth: { gte: 2 } },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    take: 18,
    select: { id: true, name: true, slug: true },
  });

  const childCategoryIds = category.children.map((c) => c.id);
  const grandChildCategoryIds = category.children.flatMap((c) =>
    c.children.map((gc) => gc.id)
  );
  const targetCategoryIds = Array.from(
    new Set([category.id, ...childCategoryIds, ...grandChildCategoryIds])
  );

  const promo = await promotionForCategories([category.id]);

  const allCategoryProducts = await prisma.product.findMany({
    where: {
      active: true,
      OR: [
        { defaultCategoryId: { in: targetCategoryIds } },
        { categories: { some: { categoryId: { in: targetCategoryIds } } } },
      ],
    },
    orderBy: [{ stock: "desc" }, { id: "desc" }],
    include: {
      categories: { select: { categoryId: true } },
      defaultCategory: {
        select: { name: true, slug: true },
      },
      images: {
        orderBy: [{ isCover: "desc" }, { position: "asc" }],
        take: 3,
      },
      variants: {
        include: {
          attributes: {
            include: {
              attributeValue: {
                include: {
                  group: true,
                },
              },
            },
          },
        },
      },
      features: {
        include: {
          feature: true,
          featureValue: true,
        },
      },
    },
  });

  // Precio con rebaja (mismo cálculo que el carrito)
  const priceMap = await cardPrices(allCategoryProducts).catch(() => new Map<number, CardPrice>());
  const characterIcons: Record<string, string> = {};
  const clientProducts = allCategoryProducts.map((prod) => {
    const charSet = new Set<string>();
    const attributesByGroup: Record<string, string[]> = {};

    for (const v of prod.variants) {
      for (const a of v.attributes) {
        const gName = (a.attributeValue.group.name || "").toLowerCase();
        const publicGroupName = (
          a.attributeValue.group.publicName ||
          a.attributeValue.group.name ||
          "Opción"
        ).trim();
        const valName = (a.attributeValue.name || "").trim();
        if (!valName) continue;

        if (
          a.attributeValue.group.legacyId === 5 ||
          gName.includes("personaje") ||
          gName.includes("pokemon") ||
          gName.includes("dinosaurio")
        ) {
          charSet.add(valName);
          const icon = resolveAttributeIcon(valName, a.attributeValue.color);
          if (icon) characterIcons[valName.toLowerCase()] = icon;
        }

        if (!attributesByGroup[publicGroupName]) {
          attributesByGroup[publicGroupName] = [];
        }
        if (!attributesByGroup[publicGroupName].includes(valName)) {
          attributesByGroup[publicGroupName].push(valName);
        }
      }
    }

    const featuresByName: Record<string, string[]> = {};
    for (const f of prod.features) {
      const fName = (f.feature.name || "").trim();
      const fVal = (f.featureValue.value || "").trim();
      if (!fName || !fVal) continue;
      if (!featuresByName[fName]) {
        featuresByName[fName] = [];
      }
      if (!featuresByName[fName].includes(fVal)) {
        featuresByName[fName].push(fVal);
      }
    }

    const pr = priceMap.get(prod.id);
    const priceIncl = pr?.priceIncl ?? Math.round(Number(prod.price || 0) * 121) / 100;
    const regularIncl = pr?.onSale ? pr.regularIncl : null;
    const coverUrl =
      prod.images[0]?.url || "/legacy-media/products/placeholder.svg";
    const imageUrls = prod.images.map((im) => im.url);

    return {
      id: prod.id,
      name: prod.name,
      slug: prod.slug,
      sku: prod.sku,
      priceIncl,
      regularIncl,
      onSale: prod.onSale || Boolean(regularIncl),
      inStock: prod.stock > 0,
      createdAt: prod.createdAt.toISOString(),
      coverUrl,
      imageUrls,
      subcategoryName: prod.defaultCategory?.name || null,
      subcategorySlug: prod.defaultCategory?.slug || null,
      characters: Array.from(charSet),
      attributesByGroup,
      featuresByName,
    };
  });

  const subcategories = category.children.map((sub) => ({
    id: sub.id,
    name: sub.name,
    slug: sub.slug,
    url: getCategoryUrl(sub),
  }));

  const descParagraphs = htmlToSafeParagraphs(category.description);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://example.com";
  const breadcrumbItems = [
    { "@type": "ListItem", position: 1, name: "Inicio", item: `${siteUrl}/` },
    ...(category.parent && category.parent.levelDepth >= 2
      ? [
          {
            "@type": "ListItem",
            position: 2,
            name: category.parent.name,
            item: `${siteUrl}${getCategoryUrl(category.parent)}`,
          },
        ]
      : []),
    {
      "@type": "ListItem",
      position: category.parent && category.parent.levelDepth >= 2 ? 3 : 2,
      name: category.name,
      item: `${siteUrl}${getCategoryUrl(category)}`,
    },
  ];

  const categoryJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
      {
        "@type": "CollectionPage",
        name: category.name,
        description:
          category.metaDescription ||
          descParagraphs[0] ||
          `Compra ${category.name} al mejor precio en Easy Shop.`,
        url: `${siteUrl}${getCategoryUrl(category)}`,
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(categoryJsonLd) }}
      />
      <StoreHeader categories={navCategories} csrfToken={csrfToken} />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-2 pb-8 sm:pt-4 space-y-4 sm:space-y-6 animate-page-enter">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-brand-600 font-semibold">
            Inicio
          </Link>
          <span>/</span>
          {category.parent && category.parent.levelDepth >= 2 && (
            <>
              <Link
                href={getCategoryUrl(category.parent)}
                className="hover:text-brand-600 font-semibold"
              >
                {category.parent.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="text-slate-900 font-bold">{category.name}</span>
        </nav>

        <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block bg-brand-50 text-brand-700 text-xs font-bold px-3 py-1 rounded-full">
                Categoría
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
                {category.name}
              </h1>
            </div>
          </div>

          {descParagraphs.length > 0 && (
            <div className="text-xs text-slate-600 space-y-2 max-w-4xl leading-relaxed">
              {descParagraphs.slice(0, 3).map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          )}

          {subcategories.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Subcategorías de {category.name}:
              </span>
              <div className="flex flex-wrap gap-2">
                {subcategories.map((sub) => (
                  <Link
                    key={sub.id}
                    href={sub.url}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-brand-600 hover:text-white text-xs font-bold text-slate-700 transition"
                  >
                    {sub.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {promo && <PromoBanner promo={promo} />}

        {/* Catálogo Interactivo con Barra de Personajes + Sidebar de Filtros + Grid sin stock */}
        <CategoryCatalogClient
          categoryName={category.name}
          subcategories={subcategories}
          products={clientProducts}
          initialCharacter={selectedCharacter}
          characterIcons={characterIcons}
        />
      </main>

      <StoreFooter />
    </div>
  );
}
