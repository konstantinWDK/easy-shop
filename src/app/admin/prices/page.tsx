import React from "react";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { AdminPricesClient } from "@/components/AdminPricesClient";

export const dynamic = "force-dynamic";

export default async function AdminPricesPage() {
  const csrfToken = getOrCreateCsrfToken();

  const cats = await prisma.category.findMany({
    where: { active: true, levelDepth: { gte: 2 } },
    orderBy: [{ levelDepth: "asc" }, { position: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      parentId: true,
      levelDepth: true,
      _count: { select: { products: true } },
    },
  });

  const byId = new Map(cats.map((c) => [c.id, c]));
  const pathOf = (id: number): string => {
    const parts: string[] = [];
    let cur = byId.get(id);
    let guard = 0;
    while (cur && guard++ < 10) {
      parts.unshift(cur.name);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return parts.join(" › ");
  };

  const byParent = new Map<number | null, typeof cats>();
  for (const c of cats) {
    const key = c.parentId && byId.has(c.parentId) ? c.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  const ordered: Array<{
    id: number;
    name: string;
    path: string;
    parentId: number | null;
    depth: number;
    hasChildren: boolean;
    productCount: number;
  }> = [];

  function walk(parentId: number | null, depth: number) {
    for (const c of byParent.get(parentId) ?? []) {
      const children = byParent.get(c.id) ?? [];
      ordered.push({
        id: c.id,
        name: c.name,
        path: pathOf(c.id),
        parentId: parentId,
        depth,
        hasChildren: children.length > 0,
        productCount: c._count.products,
      });
      walk(c.id, depth + 1);
    }
  }
  walk(null, 0);

  const categories = ordered;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900">💶 Gestión Masiva de Precios</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Aumenta o reduce precios en bloque por porcentaje o cantidad fija (€), filtrando por categoría, productos concretos y rango de PVP.
        </p>
      </div>

      <AdminPricesClient csrfToken={csrfToken} categories={categories} />
    </div>
  );
}
