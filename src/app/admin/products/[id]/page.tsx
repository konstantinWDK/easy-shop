import React from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { AdminProductEditorClient } from "@/components/AdminProductEditorClient";
import { AdminProductReviews } from "@/components/AdminProductReviews";
import { reviewImages } from "@/lib/review-images";
import { AdminProductVariants } from "@/components/AdminProductVariants";
import { AdminProductFeatures } from "@/components/AdminProductFeatures";
import variantImagesMapRaw from "@/lib/variant-images-map.json";

const variantImagesMap = variantImagesMapRaw as Record<string, number[]>;

export const dynamic = "force-dynamic";

export default async function AdminProductEditPage({
  params,
}: {
  params: { id: string };
}) {
  const csrfToken = getOrCreateCsrfToken();
  const isNew = params.id === "new";

  const categories = await prisma.category.findMany({
    where: { levelDepth: { gte: 2 } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const brands = await prisma.brand.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const charGroup = await prisma.attributeGroup.findFirst({
    where: {
      OR: [{ legacyId: 5 }, { name: { equals: "Personaje", mode: "insensitive" } }],
    },
    include: {
      values: {
        orderBy: { name: "asc" },
        select: { name: true },
      },
    },
  });

  const allCharacters = Array.from(
    new Set((charGroup?.values || []).map((v) => v.name.trim()).filter(Boolean))
  ).sort();

  if (isNew) {
    return (
      <AdminProductEditorClient
        csrfToken={csrfToken}
        categories={categories}
        brands={brands}
        allCharacters={allCharacters}
        product={{
          name: "",
          slug: "",
          sku: "",
          ean13: "",
          price: 10,
          wholesalePrice: 0,
          taxRate: 21,
          stock: 10,
          minimalQuantity: 1,
          weight: 0,
          active: true,
          onSale: false,
          shortDescription: "",
          description: "",
          metaTitle: "",
          metaDescription: "",
          defaultCategoryId: categories[0]?.id ?? 10,
          brandId: null,
          assignedCharacters: [],
          images: [],
          variants: [],
        }}
      />
    );
  }

  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    notFound();
  }

  const dbProduct = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      images: {
        orderBy: [{ isCover: "desc" }, { position: "asc" }],
      },
      features: {
        include: {
          feature: true,
          featureValue: true,
        },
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
    },
  });

  if (!dbProduct) {
    notFound();
  }

  const assignedSet = new Set<string>();
  const mappedVariants = dbProduct.variants.map((v) => {
    for (const a of v.attributes) {
      const g = a.attributeValue.group;
      if (
        g.legacyId === 5 ||
        (g.name || "").toLowerCase().includes("personaje")
      ) {
        assignedSet.add(a.attributeValue.name);
      }
    }
    const label =
      v.attributes
        .map((a) => `${a.attributeValue.group.publicName}: ${a.attributeValue.name}`)
        .join(" / ") ||
      v.sku ||
      `Variante #${v.id}`;
    return {
      id: v.id,
      sku: v.sku,
      priceImpact: Number(v.priceImpact || 0),
      stock: v.stock,
      label,
    };
  });

  const attrGroups = await prisma.attributeGroup.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: { values: { orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true } } },
  });
  const allFeatures = await prisma.feature.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: {
      values: { orderBy: { value: "asc" }, select: { id: true, value: true } },
    },
  });
  const rate = 1 + Number(dbProduct.taxRate || 21) / 100;
  const imgByLegacyOrId = new Map<number, number>();
  for (const img of dbProduct.images) {
    imgByLegacyOrId.set(img.id, img.id);
    if (img.legacyId) imgByLegacyOrId.set(img.legacyId, img.id);
  }

  const reviewRows = await prisma.productReview.findMany({
    where: { productId: dbProduct.id, deleted: false },
    orderBy: [{ reviewedAt: "desc" }, { id: "desc" }],
  });

  const source = (() => {
    try {
      return dbProduct.sourceUrl ? new URL(dbProduct.sourceUrl) : null;
    } catch {
      return null;
    }
  })();

  return (
    <div className="space-y-6">
    {source && source.protocol === "https:" && (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm">
        <span className="font-bold text-orange-800">
          🔗 Importado de {/aliexpress\./.test(source.hostname) ? "AliExpress" : source.hostname.replace(/^www\./, "")}:
        </span>
        <a
          href={source.toString()}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-orange-700 underline underline-offset-2 hover:text-orange-900 break-all"
        >
          Ver ficha del proveedor ↗
        </a>
        <span className="text-xs text-orange-700/70">Solo visible en el panel, no en la tienda.</span>
      </div>
    )}
    <AdminProductEditorClient
      csrfToken={csrfToken}
      categories={categories}
      brands={brands}
      allCharacters={allCharacters}
      product={{
        id: dbProduct.id,
        legacyId: dbProduct.legacyId,
        name: dbProduct.name,
        slug: dbProduct.slug,
        sku: dbProduct.sku || "",
        ean13: dbProduct.ean13 || "",
        price: Number(dbProduct.price || 0),
        wholesalePrice: Number(dbProduct.wholesalePrice || 0),
        taxRate: Number(dbProduct.taxRate || 21),
        stock: dbProduct.stock,
        minimalQuantity: dbProduct.minimalQuantity,
        weight: Number(dbProduct.weight || 0),
        active: dbProduct.active,
        onSale: dbProduct.onSale,
        shortDescription: dbProduct.shortDescription || "",
        description: dbProduct.description || "",
        metaTitle: dbProduct.metaTitle || "",
        metaDescription: dbProduct.metaDescription || "",
        defaultCategoryId: dbProduct.defaultCategoryId,
        brandId: dbProduct.brandId,
        assignedCharacters: Array.from(assignedSet),
        images: dbProduct.images.map((img) => ({
          id: img.id,
          url: img.url,
          isCover: img.isCover,
        })),
        variants: mappedVariants,
      }}
    />
    <AdminProductVariants
      csrfToken={csrfToken}
      productId={dbProduct.id}
      basePriceIncl={Math.round(Number(dbProduct.price) * rate * 100) / 100}
      syncedFromPrestaShop={Boolean(dbProduct.legacyId)}
      groups={attrGroups.map((g) => ({ id: g.id, name: g.publicName || g.name, values: g.values }))}
      productImages={dbProduct.images.map((img) => ({
        id: img.id,
        url: img.url,
        isCover: img.isCover,
      }))}
      variants={dbProduct.variants.map((v) => {
        const mappedIds =
          variantImagesMap[String(v.legacyId || v.id)] ||
          variantImagesMap[String(v.id)] ||
          [];
        const firstMappedId =
          (v.imageId && imgByLegacyOrId.get(v.imageId)) ||
          (mappedIds.length > 0 ? imgByLegacyOrId.get(mappedIds[0]) ?? null : null);
        return {
          id: v.id,
          attributeValueIds: v.attributes.map((a) => a.attributeValueId),
          priceImpactIncl: Math.round(Number(v.priceImpact) * rate * 100) / 100,
          stock: v.stock,
          sku: v.sku || "",
          ean13: v.ean13 || "",
          isDefault: v.isDefault,
          imageId: firstMappedId,
        };
      })}
    />
    <AdminProductReviews
      csrfToken={csrfToken}
      reviews={reviewRows.map((r) => ({
        id: r.id,
        author: r.author,
        country: r.country,
        rating: r.rating,
        text: r.text,
        images: reviewImages(r.images),
        variantLabel: r.variantLabel,
        source: r.source,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        active: r.active,
      }))}
    />
    <AdminProductFeatures
      csrfToken={csrfToken}
      productId={dbProduct.id}
      catalog={allFeatures.map((f) => ({ id: f.id, name: f.name, values: f.values }))}
      initialAssigned={dbProduct.features.map((pf) => ({
        featureId: pf.featureId,
        featureName: pf.feature.name,
        featureValueId: pf.featureValueId,
        valueName: pf.featureValue.value,
      }))}
    />
    </div>
  );
}

