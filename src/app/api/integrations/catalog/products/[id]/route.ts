import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  apiJson,
  audit,
  hidden,
  hiddenHandler,
  ownedByApi,
  requireCatalogApi,
  syncCategories,
  syncVariants,
  syncFeatures,
  uniqueProductSlug,
  ProductPayloadSchema,
} from "@/lib/catalog-integration";

export const dynamic = "force-dynamic";

/** Actualiza un producto creado previamente desde la app de agentes (solo los marcados como suyos). */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await requireCatalogApi(req, "update", 20);
  if (denied) return denied;
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return hidden();
  const parsed = ProductPayloadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiJson({ error: "Datos inválidos.", issues: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  // Solo productos creados por la API: el resto del catálogo no se puede tocar desde aquí
  const existing = await ownedByApi(id);
  if (!existing) {
    audit(req, "denied-update-not-owned", { productId: id });
    return hidden();
  }
  try {
    const brand = d.brandName
      ? await prisma.brand.findFirst({ where: { name: { equals: d.brandName, mode: "insensitive" } }, select: { id: true } })
      : null;
    const slug = d.slug ? await uniqueProductSlug(d.slug, id) : existing.slug;
    await prisma.product.update({
      where: { id },
      data: {
        name: d.name,
        slug,
        sku: d.sku || null,
        ean13: d.ean13 || null,
        ...(d.sourceUrl ? { sourceUrl: d.sourceUrl } : {}),
        price: d.price,
        wholesalePrice: d.wholesalePrice ?? 0,
        taxRate: d.taxRate ?? 21,
        stock: d.stock,
        weight: d.weight ?? 0,
        active: d.active,
        shortDescription: d.shortDescription || null,
        description: d.description || null,
        metaTitle: d.metaTitle || null,
        metaDescription: d.metaDescription || null,
        defaultCategoryId: d.defaultCategoryId ?? null,
        brandId: brand?.id ?? null,
      },
    });
    const categoryIds = Array.from(new Set([...(d.defaultCategoryId ? [d.defaultCategoryId] : []), ...d.categoryIds]));
    await syncCategories(id, categoryIds);
    await syncVariants(id, d);
    await syncFeatures(id, d.features);
    audit(req, "update", { productId: id, active: d.active, combinations: d.combinations?.length ?? 0 });
    return apiJson({ ok: true, productId: id, slug });
  } catch (e) {
    console.error("[integrations/catalog update]", e);
    return apiJson({ error: "Error actualizando producto." }, 500);
  }
}

export const GET = hiddenHandler;
export const POST = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
