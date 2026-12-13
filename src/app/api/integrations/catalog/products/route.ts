import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  API_PRODUCT_MARK,
  apiJson,
  audit,
  hiddenHandler,
  requireCatalogApi,
  syncCategories,
  syncVariants,
  syncFeatures,
  uniqueProductSlug,
  ProductPayloadSchema,
} from "@/lib/catalog-integration";

export const dynamic = "force-dynamic";


/** Búsqueda ligera para detectar duplicados antes de crear. */
export async function GET(req: NextRequest) {
  const denied = await requireCatalogApi(req, "search", 60);
  if (denied) return denied;
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return apiJson({ products: [] });
  const words = q.split(/\s+/).filter((w) => w.length > 2).slice(0, 5);
  const products = await prisma.product.findMany({
    where: {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { equals: q } },
        { ean13: { equals: q } },
        ...(words.length > 1 ? [{ AND: words.map((w) => ({ name: { contains: w, mode: "insensitive" as const } })) }] : []),
      ],
    },
    // Solo lo necesario para detectar duplicados (sin SKU, slug ni imágenes)
    select: { id: true, name: true, active: true, price: true },
    take: 8,
    orderBy: { updatedAt: "desc" },
  });
  return apiJson({ products: products.map((p) => ({ ...p, price: Number(p.price) })) });
}

async function resolveBrand(name?: string): Promise<number | null> {
  if (!name) return null;
  const hit = await prisma.brand.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true } });
  return hit?.id ?? null; // No crea marcas nuevas automáticamente
}

/** Crea un producto (por defecto desactivado = borrador en la tienda). */
export async function POST(req: NextRequest) {
  const denied = await requireCatalogApi(req, "create", 20);
  if (denied) return denied;
  const parsed = ProductPayloadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiJson({ error: "Datos inválidos.", issues: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  try {
    const slug = await uniqueProductSlug(d.slug || d.name);
    const categoryIds = Array.from(new Set([...(d.defaultCategoryId ? [d.defaultCategoryId] : []), ...d.categoryIds]));
    const defaultCat = d.defaultCategoryId
      ? await prisma.category.findUnique({ where: { id: d.defaultCategoryId }, select: { id: true } })
      : null;
    const product = await prisma.product.create({
      data: {
        name: d.name,
        slug,
        sku: d.sku || null,
        supplierReference: API_PRODUCT_MARK, // marca: creado por la API (solo estos se pueden modificar desde aquí)
        sourceUrl: d.sourceUrl || null,
        ean13: d.ean13 || null,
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
        defaultCategoryId: defaultCat?.id ?? null,
        brandId: await resolveBrand(d.brandName),
      },
      select: { id: true, slug: true },
    });
    await syncCategories(product.id, categoryIds);
    await syncVariants(product.id, d);
    await syncFeatures(product.id, d.features);
    audit(req, "create", { productId: product.id, active: d.active, name: d.name, combinations: d.combinations?.length ?? 0 });
    return apiJson({ ok: true, productId: product.id, slug: product.slug });
  } catch (e) {
    console.error("[integrations/catalog create]", e);
    return apiJson({ error: "Error creando producto." }, 500);
  }
}

export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
