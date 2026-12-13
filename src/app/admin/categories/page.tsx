import React from "react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesAndAttributesPage() {
  let categories: Array<{
    id: number;
    legacyId: number | null;
    name: string;
    slug: string;
    levelDepth: number;
    active: boolean;
    parent: { name: string } | null;
    _count: { products: number };
  }> = [];

  let attributeGroups: Array<{
    id: number;
    name: string;
    publicName: string;
    _count: { values: number };
  }> = [];

  let features: Array<{
    id: number;
    name: string;
    _count: { values: number; products: number };
  }> = [];

  try {
    [categories, attributeGroups, features] = await Promise.all([
      prisma.category.findMany({
        orderBy: [{ levelDepth: "asc" }, { position: "asc" }],
        include: {
          parent: { select: { name: true } },
          _count: { select: { products: true } },
        },
      }),
      prisma.attributeGroup.findMany({
        orderBy: { position: "asc" },
        include: { _count: { select: { values: true } } },
      }),
      prisma.feature.findMany({
        orderBy: { position: "asc" },
        include: { _count: { select: { values: true, products: true } } },
      }),
    ]);
  } catch {
    // DB not initialized
  }

  return (
    <div className="space-y-8">
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h2 className="text-base font-extrabold text-slate-900">
            Árbol de Categorías Migradas ({categories.length})
          </h2>
          <p className="text-xs text-slate-500">
            Jerarquía completa de categorías y subcategorías importadas desde PrestaShop
          </p>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase sticky top-0">
              <tr>
                <th className="px-4 py-3">ID (PS)</th>
                <th className="px-4 py-3">Nombre Categoría</th>
                <th className="px-4 py-3">Categoría Padre</th>
                <th className="px-4 py-3">Nivel</th>
                <th className="px-4 py-3">Slug URL</th>
                <th className="px-4 py-3">Productos</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    #{c.id} (PS:{c.legacyId})
                  </td>
                  <td className="px-4 py-2.5 font-bold text-slate-900">{c.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{c.parent?.name || "-"}</td>
                  <td className="px-4 py-2.5">Nivel {c.levelDepth}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">{c.slug}</td>
                  <td className="px-4 py-2.5 font-bold">{c._count.products}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {c.active ? "Activa" : "Inactiva"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">
              Grupos de Atributos ({attributeGroups.length})
            </h2>
            <p className="text-xs text-slate-500">
              Tallas, colores, modelos y variaciones de productos
            </p>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Grupo</th>
                  <th className="px-4 py-2.5">Nombre Público</th>
                  <th className="px-4 py-2.5">Valores Totales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attributeGroups.map((ag) => (
                  <tr key={ag.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{ag.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{ag.publicName}</td>
                    <td className="px-4 py-2.5 font-bold text-brand-600">
                      {ag._count.values} valores
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">
              Características Técnicas ({features.length})
            </h2>
            <p className="text-xs text-slate-500">
              Especificaciones de las fichas de juguetes (edad, material, dimensiones, etc.)
            </p>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Característica</th>
                  <th className="px-4 py-2.5">Valores</th>
                  <th className="px-4 py-2.5">Productos Asociados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {features.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{f.name}</td>
                    <td className="px-4 py-2.5">{f._count.values}</td>
                    <td className="px-4 py-2.5 font-bold text-brand-600">
                      {f._count.products} fichas
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

