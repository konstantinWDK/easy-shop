import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiJson, hiddenHandler, requireCatalogApi } from "@/lib/catalog-integration";

export const dynamic = "force-dynamic";

/** Taxonomía de la tienda para que los agentes elijan categorías, personajes, marcas y características existentes. */
export async function GET(req: NextRequest) {
  const denied = await requireCatalogApi(req, "meta", 30);
  if (denied) return denied;

  const [categories, brands, characterGroup, features, attributeGroups] = await Promise.all([
    prisma.category.findMany({
      where: { active: true, isRoot: false },
      select: { id: true, name: true, parentId: true, levelDepth: true },
      orderBy: [{ levelDepth: "asc" }, { position: "asc" }],
    }),
    prisma.brand.findMany({ where: { active: true }, select: { id: true, name: true } }),
    prisma.attributeGroup.findFirst({
      where: { OR: [{ legacyId: 5 }, { name: { equals: "Personaje", mode: "insensitive" } }] },
      select: { values: { select: { name: true }, orderBy: { name: "asc" } } },
    }),
    prisma.feature.findMany({
      select: { id: true, name: true, values: { select: { id: true, value: true }, take: 100 } },
      orderBy: { position: "asc" },
    }),
    prisma.attributeGroup.findMany({
      where: { NOT: { OR: [{ legacyId: 5 }, { name: { equals: "Personaje", mode: "insensitive" } }] } },
      select: { id: true, name: true, values: { select: { id: true, name: true, color: true }, take: 100, orderBy: { position: "asc" } } },
      orderBy: { position: "asc" },
    }),
  ]);

  const byId = new Map(categories.map((c) => [c.id, c]));
  const pathOf = (id: number): string => {
    const parts: string[] = [];
    let cur = byId.get(id);
    let guard = 0;
    while (cur && guard++ < 10) {
      if (cur.levelDepth > 1) parts.unshift(cur.name);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return parts.join(" > ");
  };

  return apiJson({
    categories: categories
      .filter((c) => c.levelDepth > 1)
      .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, path: pathOf(c.id) })),
    brands,
    characters: (characterGroup?.values || []).map((v) => v.name),
    features: features.map((f) => ({ id: f.id, name: f.name, examples: f.values.map((v) => v.value), values: f.values })),
    /** Grupos de atributos para combinaciones (Color, Caja, Tamaño, Modelo…), sin Personaje */
    attributeGroups: attributeGroups.map((g) => ({ id: g.id, name: g.name, examples: g.values.map((v) => v.name), values: g.values })),
  });
}

export const POST = hiddenHandler;
export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
