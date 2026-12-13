import React from "react";
import { PromoBanner } from "@/components/PromoBanner";
import { promotionForCategories } from "@/lib/promotions";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { activeDiscounts, cardPrices, pickDiscount, type CardPrice } from "@/lib/discounts";
import { saleUnitIncl, unitPrices } from "@/lib/pricing";
import { PriceTag } from "@/components/PriceTag";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { htmlToSafeParagraphs } from "@/lib/security";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { RecentlyViewedProducts } from "@/components/RecentlyViewedProducts";
import { getCategoryUrl, getProductUrl } from "@/lib/urls";
import { resolveColorHex } from "@/lib/color-names";
import { Sparkles, Flame } from "lucide-react";
import variantImagesMapRaw from "@/lib/variant-images-map.json";
import { ProductReviews } from "@/components/ProductReviews";
import { reviewImages } from "@/lib/review-images";
import attributeSwatchesMapRaw from "@/lib/attribute-swatches-map.json";

const variantImagesMap = variantImagesMapRaw as Record<string, number[]>;
const attributeSwatchesMap = attributeSwatchesMapRaw as Record<string, string>;

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const decodedSlug = decodeURIComponent(params.slug).replace(/[\)\,\.\;\:\!\?]+$/, "");
  const product = await prisma.product.findUnique({
    where: { slug: decodedSlug },
    include: {
      images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 1 },
    },
  });
  if (!product) {
    return { title: "Producto no encontrado | Easy Shop" };
  }
  const cleanDesc =
    product.metaDescription ||
    htmlToSafeParagraphs(product.shortDescription)[0] ||
    htmlToSafeParagraphs(product.description)[0] ||
    `Compra ${product.name} al mejor precio en Easy Shop.`;
  const imageUrl = product.images[0]?.url
    ? product.images[0].url.startsWith("/") ? product.images[0].url : `/${product.images[0].url}`
    : null;
  return {
    title: product.metaTitle || product.name,
    description: cleanDesc,
    alternates: {
      canonical: getProductUrl(product),
    },
    openGraph: {
      title: product.metaTitle || product.name,
      description: cleanDesc,
      ...(imageUrl ? { images: [{ url: imageUrl, width: 800, height: 800, alt: product.name }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: product.metaTitle || product.name,
      description: cleanDesc,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const csrfToken = getOrCreateCsrfToken();
  const rawDecoded = decodeURIComponent(params.slug);
  const decodedSlug = rawDecoded.replace(/[\)\,\.\;\:\!\?]+$/, "");
  if (rawDecoded !== decodedSlug) {
    permanentRedirect(`/producto/${decodedSlug}`);
  }

  const categories = await prisma.category.findMany({
    where: { active: true, levelDepth: { gte: 2 } },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    take: 18,
    select: { id: true, name: true, slug: true },
  });

  const product = await prisma.product.findUnique({
    where: { slug: decodedSlug },
    include: {
      brand: true,
      defaultCategory: true,
      categories: { include: { category: true } },
      images: { orderBy: [{ isCover: "desc" }, { position: "asc" }] },
      reviews: {
        where: { active: true, deleted: false },
        orderBy: [{ reviewedAt: "desc" }, { id: "desc" }],
        take: 30,
        select: { id: true, author: true, rating: true, text: true, images: true, variantLabel: true, reviewedAt: true },
      },
      variants: {
        include: {
          attributes: {
            include: {
              attributeValue: {
                include: { group: true },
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

  if (!product) {
    const legacyMatch = decodedSlug.match(/^(\d+)(?:-\d+)?-(.+?)(?:\.html)?$/i);
    const cleanCandidate = (legacyMatch ? legacyMatch[2] : decodedSlug).replace(/\.html$/i, "");
    const legacyIdNum = legacyMatch ? Number(legacyMatch[1]) : Number(decodedSlug);

    const byLegacyOrClean = await prisma.product.findFirst({
      where: {
        OR: [
          ...(Number.isInteger(legacyIdNum) && legacyIdNum > 0 ? [{ legacyId: legacyIdNum }] : []),
          { slug: cleanCandidate },
        ],
      },
      select: { slug: true },
    });

    if (byLegacyOrClean) {
      permanentRedirect(getProductUrl(byLegacyOrClean));
    }
    notFound();
  }

  // Productos desactivados: no se muestran ni se pueden comprar (igual que en PrestaShop).
  if (!product.active) notFound();

  // Extraer IDs de valores de atributo (especialmente Personaje) y categorías del producto actual
  const productAttributeValueIds = Array.from(
    new Set(
      product.variants.flatMap((v) => v.attributes.map((a) => a.attributeValueId))
    )
  );
  const productCharacterValueIds = Array.from(
    new Set(
      product.variants.flatMap((v) =>
        v.attributes
          .filter((a) => {
            const gName = (a.attributeValue.group.name || "").toLowerCase();
            return (
              a.attributeValue.group.legacyId === 5 ||
              gName.includes("personaje") ||
              gName.includes("pokemon") ||
              gName.includes("dinosaurio")
            );
          })
          .map((a) => a.attributeValueId)
      )
    )
  );
  const productCharacterNames = Array.from(
    new Set(
      product.variants.flatMap((v) =>
        v.attributes
          .filter((a) => {
            const gName = (a.attributeValue.group.name || "").toLowerCase();
            return (
              a.attributeValue.group.legacyId === 5 ||
              gName.includes("personaje") ||
              gName.includes("pokemon") ||
              gName.includes("dinosaurio")
            );
          })
          .map((a) => a.attributeValue.name)
      )
    )
  );

  const allProductCategoryIds = Array.from(
    new Set([
      ...(product.defaultCategoryId ? [product.defaultCategoryId] : []),
      ...product.categories.map((c) => c.categoryId),
    ])
  );
  const promo = await promotionForCategories(allProductCategoryIds);

  // 1. Más productos de la misma categoría (hasta 8 productos)
  const sameCategoryProducts = await prisma.product.findMany({
    where: {
      active: true,
      id: { not: product.id },
      ...(product.defaultCategoryId
        ? {
            OR: [
              { defaultCategoryId: product.defaultCategoryId },
              { categories: { some: { categoryId: product.defaultCategoryId } } },
            ],
          }
        : allProductCategoryIds.length > 0
        ? { categories: { some: { categoryId: { in: allProductCategoryIds } } } }
        : {}),
    },
    orderBy: [{ stock: "desc" }, { id: "desc" }],
    take: 8,
    include: {
      defaultCategory: { select: { name: true, slug: true } },
      images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 1 },
      categories: { select: { categoryId: true } },
    },
  });

  const excludedIdsForRecommended = [
    product.id,
    ...sameCategoryProducts.map((p) => p.id),
  ];

  // 2. Productos Recomendados (mismo Personaje/atributo, categorías secundarias o destacados en oferta)
  let recommendedProducts = await prisma.product.findMany({
    where: {
      active: true,
      id: { notIn: excludedIdsForRecommended },
      OR: [
        ...(productAttributeValueIds.length > 0
          ? [
              {
                variants: {
                  some: {
                    attributes: {
                      some: {
                        attributeValueId: { in: productAttributeValueIds },
                      },
                    },
                  },
                },
              },
            ]
          : []),
        ...(allProductCategoryIds.length > 0
          ? [
              {
                categories: {
                  some: {
                    categoryId: { in: allProductCategoryIds },
                  },
                },
              },
            ]
          : []),
        { onSale: true },
      ],
    },
    orderBy: [{ onSale: "desc" }, { stock: "desc" }, { id: "desc" }],
    take: 10,
    include: {
      defaultCategory: { select: { name: true, slug: true } },
      images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 3 },
      categories: { select: { categoryId: true } },
    },
  });

  // 1b. Productos del mismo personaje (si existen)
  const sameCharacterProducts =
    productCharacterValueIds.length > 0
      ? await prisma.product.findMany({
          where: {
            active: true,
            id: { not: product.id },
            variants: {
              some: {
                attributes: {
                  some: {
                    attributeValueId: { in: productCharacterValueIds },
                  },
                },
              },
            },
          },
          orderBy: [{ stock: "desc" }, { id: "desc" }],
          take: 10,
          include: {
            defaultCategory: { select: { name: true, slug: true } },
            images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 3 },
            categories: { select: { categoryId: true } },
          },
        })
      : [];

  // Si aún faltan hasta completar 8 recomendados, rellenar con productos top
  if (recommendedProducts.length < 8) {
    const extraNeeded = 8 - recommendedProducts.length;
    const extraExcluded = [
      ...excludedIdsForRecommended,
      ...recommendedProducts.map((p) => p.id),
    ];
    const fallbackRecommended = await prisma.product.findMany({
      where: {
        active: true,
        stock: { gt: 0 },
        id: { notIn: extraExcluded },
      },
      orderBy: [{ stock: "desc" }, { id: "desc" }],
      take: extraNeeded,
      include: {
        defaultCategory: { select: { name: true, slug: true } },
        images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 3 },
        categories: { select: { categoryId: true } },
      },
    });
    recommendedProducts = [...recommendedProducts, ...fallbackRecommended];
  }

  const ribbonProducts =
    sameCharacterProducts.length > 0
      ? [
          ...sameCharacterProducts,
          ...recommendedProducts.filter((r) => !sameCharacterProducts.some((c) => c.id === r.id)),
        ].slice(0, 12)
      : recommendedProducts;
  const hasSameCharacter = sameCharacterProducts.length > 0;

  const shortParagraphs = htmlToSafeParagraphs(product.shortDescription);
  const fullParagraphs = htmlToSafeParagraphs(product.description);

  // Mapa rápido de ID de imagen -> URL para asociar imágenes específicas a cada variante/combinación
  const productImageById = new Map<number, string>();
  for (const img of product.images) {
    productImageById.set(img.id, img.url);
    if (img.legacyId) {
      productImageById.set(img.legacyId, img.url);
    }
  }

  // Foto propia de cada valor de atributo (de la combinación que la tiene): se usa como miniatura en el selector
  const isCharacterGroup = (g: { legacyId: number | null; name: string }) => g.legacyId === 5 || /^personaje$/i.test(g.name);
  const valuePhoto = new Map<number, string>();
  for (const v of product.variants) {
    const url = v.imageId ? productImageById.get(v.imageId) : undefined;
    if (!url) continue;
    for (const a of v.attributes) {
      if (!isCharacterGroup(a.attributeValue.group) && !valuePhoto.has(a.attributeValue.id)) valuePhoto.set(a.attributeValue.id, url);
    }
  }

  const clientVariants = product.variants.map((v, vIdx) => {
    const mappedImgIds = [
      ...(v.imageId && productImageById.has(v.imageId) ? [v.imageId] : []),
      ...(variantImagesMap[String(v.legacyId || v.id)] || variantImagesMap[String(v.id)] || []),
    ];
    const variantImageUrls = mappedImgIds
      .map((imgId) => productImageById.get(Number(imgId)))
      .filter((u): u is string => Boolean(u));

    const mappedAttrs = v.attributes.map((a) => {
      const valLegacyOrId = String(
        a.attributeValue.legacyId || a.attributeValue.id
      );
      const photoUrl = valuePhoto.get(a.attributeValue.id) || null;
      const storedColor = a.attributeValue.color || null;
      const isStoredIcon = Boolean(
        storedColor && (storedColor.startsWith("/") || storedColor.startsWith("http"))
      );
      const isColorGroup = /color/i.test(a.attributeValue.group.name || "");
      const colorHex = isColorGroup
        ? resolveColorHex(a.attributeValue.name, storedColor)
        : storedColor && /^#[0-9a-fA-F]{3,8}$/.test(storedColor)
        ? storedColor
        : null;
      // Si la combinación no tiene imagen propia (photoUrl) ni icono de atributo guardado, no ponemos imagen falsa.
      const swatchUrl = photoUrl || (isStoredIcon ? storedColor : null) || (!isColorGroup ? attributeSwatchesMap[valLegacyOrId] || null : null);
      return {
        groupId: a.attributeValue.group.id,
        groupName: (
          a.attributeValue.group.publicName ||
          a.attributeValue.group.name
        ).trim(),
        valueId: a.attributeValue.id,
        valueName: a.attributeValue.name,
        swatchUrl,
        isPhoto: Boolean(photoUrl && swatchUrl === photoUrl),
        colorHex,
      };
    });

    const firstSwatch =
      mappedAttrs.find((a) => a.swatchUrl)?.swatchUrl || null;
    const firstColor =
      mappedAttrs.find((a) => a.colorHex)?.colorHex || null;

    const label =
      mappedAttrs.map((a) => `${a.groupName}: ${a.valueName}`).join(" / ") ||
      v.sku ||
      `Opción #${vIdx + 1}`;

    return {
      id: v.id,
      sku: v.sku,
      ean13: v.ean13,
      priceImpact: Number(v.priceImpact || 0),
      stock: v.stock,
      isDefault: v.isDefault,
      label,
      imageUrl: variantImageUrls[0] || null,
      imageUrls: variantImageUrls,
      swatchUrl: firstSwatch,
      colorHex: firstColor,
      attributes: mappedAttrs,
    };
  });

  // Rebaja de catálogo de este producto (la misma que aplica el carrito al cobrar)
  const discountRows = await activeDiscounts().catch(() => []);
  const baseRegularIncl = unitPrices(Number(product.price || 0), 0, Number(product.taxRate ?? 21)).unitIncl;
  const sale = pickDiscount(discountRows, product.id, [product.defaultCategoryId, ...product.categories.map((c) => c.categoryId)], baseRegularIncl);
  const currentPriceIncl = saleUnitIncl(baseRegularIncl, sale).toFixed(2);
  const relatedPrices = await cardPrices([...ribbonProducts, ...sameCategoryProducts]).catch(() => new Map<number, CardPrice>());
  const relPrice = (item: { id: number; price: unknown }) =>
    relatedPrices.get(item.id) ?? { priceIncl: Math.round(Number(item.price || 0) * 121) / 100, regularIncl: 0, percentOff: 0, onSale: false };
  const currentCoverUrl =
    product.images[0]?.url || "/legacy-media/products/placeholder.svg";

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://example.com";
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: htmlToSafeParagraphs(product.shortDescription)[0] || htmlToSafeParagraphs(product.description)[0] || product.name,
    image: product.images.map((i) => `${siteUrl}${i.url.startsWith("/") ? "" : "/"}${i.url}`),
    sku: product.sku || undefined,
    gtin13: product.ean13 || undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
    url: `${siteUrl}${getProductUrl(product)}`,
    offers: {
      "@type": "Offer",
      url: `${siteUrl}${getProductUrl(product)}`,
      priceCurrency: "EUR",
      price: currentPriceIncl,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "Easy Shop" },
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: `${siteUrl}/` },
      ...(product.defaultCategory
        ? [
            {
              "@type": "ListItem",
              position: 2,
              name: product.defaultCategory.name,
              item: `${siteUrl}${getCategoryUrl(product.defaultCategory)}`,
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: product.defaultCategory ? 3 : 2,
        name: product.name,
        item: `${siteUrl}${getProductUrl(product)}`,
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <StoreHeader categories={categories} csrfToken={csrfToken} />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-2 pb-28 sm:pb-8 sm:pt-4 space-y-4 sm:space-y-8 animate-page-enter">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-brand-600 font-semibold">
            Inicio
          </Link>
          <span>/</span>
          {product.defaultCategory && (
            <>
              <Link
                href={getCategoryUrl(product.defaultCategory)}
                className="hover:text-brand-600 font-semibold"
              >
                {product.defaultCategory.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="text-slate-800 font-bold truncate">{product.name}</span>
        </nav>

        {promo && (
          <PromoBanner
            promo={promo}
            href={product.defaultCategory ? getCategoryUrl(product.defaultCategory) : undefined}
          />
        )}

        {/* Ficha Principal Interactiva */}
        <ProductDetailClient
          product={{
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            ean13: product.ean13,
            shortDescriptionParagraphs: shortParagraphs,
            basePriceExcl: Number(product.price || 0),
            taxRate: Number(product.taxRate ?? 21),
            sale,
            stock: product.stock,
            images: product.images.map((i) => ({
              id: i.id,
              url: i.url,
              legend: i.legend,
              isCover: i.isCover,
            })),
            variants: clientVariants,
          }}
          ribbonProducts={ribbonProducts.map((item) => ({
            id: item.id,
            name: item.name,
            href: getProductUrl(item),
            priceIncl: relPrice(item).priceIncl.toFixed(2),
            regularIncl: relPrice(item).onSale ? relPrice(item).regularIncl.toFixed(2) : undefined,
            imageUrls: item.images.map((im) => im.url),
            categoryName: item.defaultCategory?.name || null,
          }))}
        />

        {/* Opiniones con fotos (importadas o del admin) */}
        <ProductReviews
          reviews={product.reviews
            .map((r) => ({ ...r, images: reviewImages(r.images), reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null }))
            .filter((r) => r.images.length > 0)}
        />

        {/* Descripción y Ficha Técnica */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {fullParagraphs.length > 0 && (
            <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 md:p-8 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900 border-b border-slate-100 pb-3">
                Descripción del Producto
              </h2>
              <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                {fullParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>
          )}

          <div
            className={`${
              fullParagraphs.length > 0 ? "" : "lg:col-span-3"
            } bg-white rounded-3xl border border-slate-200 p-6 md:p-8 space-y-4`}
          >
            <h2 className="text-lg font-extrabold text-slate-900 border-b border-slate-100 pb-3">
              Características y Ficha Técnica
            </h2>
            <dl className="divide-y divide-slate-100 text-xs">
              {product.brand && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="font-bold text-slate-600">Marca / Fabricante</dt>
                  <dd className="text-slate-900 font-semibold">{product.brand.name}</dd>
                </div>
              )}
              {productCharacterNames.length > 0 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="font-bold text-slate-600">Personajes / Saga</dt>
                  <dd className="text-purple-700 font-extrabold text-right">
                    {productCharacterNames.join(", ")}
                  </dd>
                </div>
              )}
              {product.sku && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="font-bold text-slate-600">Referencia (SKU)</dt>
                  <dd className="text-slate-900">{product.sku}</dd>
                </div>
              )}
              {product.ean13 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="font-bold text-slate-600">Código EAN13</dt>
                  <dd className="text-slate-900">{product.ean13}</dd>
                </div>
              )}
              {Number(product.weight) > 0 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="font-bold text-slate-600">Peso</dt>
                  <dd className="text-slate-900">{Number(product.weight).toFixed(2)} kg</dd>
                </div>
              )}
              {product.features.map((f) => (
                <div
                  key={`${f.featureId}-${f.featureValueId}`}
                  className="py-2.5 flex justify-between gap-2"
                >
                  <dt className="font-bold text-slate-600">{f.feature.name}</dt>
                  <dd className="text-slate-900 font-medium text-right">
                    {f.featureValue.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* SECCIÓN 1: MÁS PRODUCTOS DE LA MISMA CATEGORÍA */}
        {sameCategoryProducts.length > 0 && (
          <section className="pt-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-600">
                  Misma Colección
                </span>
                <h2 className="inline-flex items-center gap-2 text-xl font-black text-slate-900">
                  <Sparkles className="w-5 h-5 text-brand-600 shrink-0" />
                  <span>
                    Más productos de{" "}
                    {product.defaultCategory ? product.defaultCategory.name : "esta categoría"}
                  </span>
                </h2>
              </div>
              {product.defaultCategory && (
                <Link
                  href={getCategoryUrl(product.defaultCategory)}
                  className="inline-flex items-center gap-1.5 bg-white hover:bg-brand-600 text-slate-800 hover:text-white border border-slate-200 hover:border-brand-600 px-4 py-2 rounded-xl text-xs font-extrabold transition shadow-sm"
                >
                  <span>Ver toda la categoría {product.defaultCategory.name}</span>
                  <span>→</span>
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
              {sameCategoryProducts.map((item) => {
                const pr = relPrice(item);
                const coverUrl =
                  item.images[0]?.url || "/legacy-media/products/placeholder.svg";

                return (
                  <Link
                    key={item.id}
                    href={getProductUrl(item)}
                    className="group bg-white rounded-2xl border border-slate-200 hover:border-brand-500 hover:shadow-xl transition overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-square bg-white p-4 flex items-center justify-center border-b border-slate-100">
                      <img
                        src={coverUrl}
                        alt={item.name}
                        className="max-h-full max-w-full object-contain group-hover:scale-105 transition"
                      />
                      {(item.onSale || pr.onSale) && (
                        <span className="absolute top-2.5 left-2.5 text-[10px] font-extrabold uppercase bg-[#e0245e] text-white px-2 py-0.5 rounded-full shadow">
                          {pr.onSale ? `-${pr.percentOff}%` : "¡Oferta!"}
                        </span>
                      )}
                    </div>

                    <div className="p-3 sm:p-3.5 flex flex-col gap-1">
                      {item.defaultCategory && (
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          {item.defaultCategory.name}
                        </span>
                      )}
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-brand-600 leading-snug">
                        {item.name}
                      </h3>

                      <PriceTag className="pt-1" priceIncl={pr.priceIncl} regularIncl={pr.onSale ? pr.regularIncl : null} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* SECCIÓN 3: PRODUCTOS VISTOS RECIENTEMENTE (Client Tracker) */}
        <RecentlyViewedProducts
          currentProduct={{
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            priceIncl: currentPriceIncl,
            imageUrl: currentCoverUrl,
            stock: product.stock,
            categoryName: product.defaultCategory?.name || null,
          }}
        />

        {/* Colecciones destacadas de Easy Shop */}
        <section className="pt-2 space-y-3">
          <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Colecciones destacadas</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/categoria/gorras-dragon-ball"
              className="rounded-2xl overflow-hidden border border-slate-200 hover:shadow-lg transition block"
            >
              <img
                src="/legacy-media/cms/banners/gorras-dragon-ball-baratas.jpg"
                alt="Gorras Dragon Ball"
                className="w-full h-auto object-cover"
              />
            </Link>
            <Link
              href="/categoria/looney-tunes"
              className="rounded-2xl overflow-hidden border border-slate-200 hover:shadow-lg transition block"
            >
              <img
                src="/legacy-media/cms/banners/gorras-looney-tunes-baratas.jpg"
                alt="Gorras Looney Tunes"
                className="w-full h-auto object-cover"
              />
            </Link>
            <Link
              href="/categoria/gorras-pokemon"
              className="rounded-2xl overflow-hidden border border-slate-200 hover:shadow-lg transition block"
            >
              <img
                src="/legacy-media/cms/banners/gorras-pokemon-online.jpg"
                alt="Gorras Pokémon"
                className="w-full h-auto object-cover"
              />
            </Link>
          </div>
        </section>
      </main>

      <StoreFooter />
    </div>
  );
}
