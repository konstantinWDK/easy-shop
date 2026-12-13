import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiJson, audit, CategoryPayloadSchema, hiddenHandler, requireCatalogApi, seoCategoryFields, slugify } from "@/lib/catalog-integration";

export const dynamic = "force-dynamic";

/**
 * Crea (o reutiliza) una subcategoría optimizada para SEO.
 * Idempotente: si ya existe una con el mismo nombre bajo el mismo padre, la devuelve con created=false.
 */
export async function POST(req: NextRequest) {
  const denied = await requireCatalogApi(req, "category", 10);
  if (denied) return denied;
  const parsed = CategoryPayloadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiJson({ error: "Datos inválidos.", issues: parsed.error.flatten() }, 400);
  const d = parsed.data;
  try {
    const parent = await prisma.category.findUnique({
      where: { id: d.parentId },
      select: { id: true, name: true, levelDepth: true, active: true, isRoot: true },
    });
    // Solo bajo «Inicio» (isRoot) o una categoría normal activa; nunca bajo la raíz técnica (nivel 0).
    if (!parent || parent.levelDepth < 1 || !parent.active) return apiJson({ error: "Categoría padre no válida." }, 400);

    const existing = await prisma.category.findFirst({
      where: { parentId: parent.id, name: { equals: d.name, mode: "insensitive" } },
      select: { id: true, slug: true, name: true },
    });
    if (existing) return apiJson({ ok: true, created: false, categoryId: existing.id, slug: existing.slug, name: existing.name });

    const seo = seoCategoryFields(d, parent.isRoot ? null : parent.name);
    let slug = slugify(d.slug || seo.defaultSlug) || "categoria";
    for (let i = 2; await prisma.category.findUnique({ where: { slug }, select: { id: true } }); i++) {
      slug = `${slugify(d.slug || seo.defaultSlug)}-${i}`;
      if (i > 30) { slug = `${slug}-${Date.now()}`; break; }
    }
    const last = await prisma.category.aggregate({ where: { parentId: parent.id }, _max: { position: true } });
    const cat = await prisma.category.create({
      data: {
        name: d.name,
        slug,
        parentId: parent.id,
        levelDepth: parent.levelDepth + 1,
        position: (last._max.position ?? -1) + 1,
        active: true,
        description: seo.description,
        metaTitle: seo.metaTitle,
        metaDescription: seo.metaDescription,
      },
      select: { id: true, slug: true, name: true },
    });
    audit(req, "create-category", { categoryId: cat.id, name: cat.name, parentId: parent.id, slug: cat.slug });
    return apiJson({ ok: true, created: true, categoryId: cat.id, slug: cat.slug, name: cat.name });
  } catch (e) {
    console.error("[integrations/catalog category]", e);
    return apiJson({ error: "Error creando categoría." }, 500);
  }
}

export const GET = hiddenHandler;
export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
