import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { adminUrl, getProductUrl } from "@/lib/urls";
import { AdminDeleteProductButton } from "@/components/AdminDeleteProductButton";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams?: { q?: string; page?: string; sort?: string };
}) {
  const csrfToken = getOrCreateCsrfToken();
  const q = (searchParams?.q || "").trim();
  const sort = (searchParams?.sort || "newest").trim();
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 25;

  const orderBy =
    sort === "oldest"
      ? [{ id: "asc" as const }]
      : sort === "updated"
        ? [{ updatedAt: "desc" as const }, { id: "desc" as const }]
        : sort === "price_asc"
          ? [{ price: "asc" as const }]
          : sort === "price_desc"
            ? [{ price: "desc" as const }]
            : sort === "stock_asc"
              ? [{ stock: "asc" as const }, { id: "desc" as const }]
              : [{ createdAt: "desc" as const }, { id: "desc" as const }];

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
      { ean13: { contains: q, mode: "insensitive" } },
    ];
  }

  let total = 0;
  let products: Array<{
    id: number;
    legacyId: number | null;
    name: string;
    slug: string;
    sku: string | null;
    ean13: string | null;
    price: unknown;
    stock: number;
    active: boolean;
    onSale: boolean;
    defaultCategory: { name: string } | null;
    images: Array<{ url: string }>;
    variants: Array<{
      attributes: Array<{
        attributeValue: {
          name: string;
          group: { legacyId: number | null; name: string };
        };
      }>;
    }>;
    _count: { images: number; variants: number; features: number };
  }> = [];

  try {
    total = await prisma.product.count({ where });
    products = await prisma.product.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        defaultCategory: { select: { name: true } },
        images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 1 },
        variants: {
          include: {
            attributes: {
              include: {
                attributeValue: {
                  include: {
                    group: { select: { legacyId: true, name: true } },
                  },
                },
              },
            },
          },
        },
        _count: { select: { images: true, variants: true, features: true } },
      },
    });
  } catch {
    // DB not initialized
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Gestión de Productos, Precios y Personajes ({total})
          </h2>
          <p className="text-xs text-slate-500">
            Modifica precios, ofertas, stock, personajes del filtro de Figuras de Acción y SEO
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form method="GET" action={adminUrl("/products")} className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por nombre, SKU, EAN13..."
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-60"
            />
            <select
              name="sort"
              defaultValue={sort}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700"
            >
              <option value="newest">Últimos añadidos</option>
              <option value="updated">Últimos actualizados</option>
              <option value="oldest">Más antiguos (ID ↑)</option>
              <option value="price_asc">Precio: menor a mayor</option>
              <option value="price_desc">Precio: mayor a menor</option>
              <option value="stock_asc">Menor stock primero</option>
            </select>
            <button
              type="submit"
              className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl"
            >
              Filtrar
            </button>
          </form>

          <Link
            href={adminUrl("/discounts")}
            className="bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold px-4 py-2 rounded-xl shadow-sm transition"
          >
            🏷️ Reglas de Descuento
          </Link>

          <Link
            href={adminUrl("/products/new")}
            className="bg-brand-600 hover:bg-brand-500 text-white text-xs font-extrabold px-4 py-2 rounded-xl shadow-sm transition"
          >
            + Nuevo Producto
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">ID / PS</th>
                <th className="px-4 py-3">Foto</th>
                <th className="px-4 py-3">Producto y Personajes</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3">SKU / EAN13</th>
                <th className="px-4 py-3">Precio (s/IVA)</th>
                <th className="px-4 py-3">PVP (c/IVA)</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => {
                const base = Number(p.price || 0);
                const pvp = (base * 1.21).toFixed(2);
                const img = p.images[0]?.url || "/legacy-media/products/placeholder.svg";

                const charsSet = new Set<string>();
                for (const v of p.variants) {
                  for (const a of v.attributes) {
                    const g = a.attributeValue.group;
                    if (
                      g.legacyId === 5 ||
                      (g.name || "").toLowerCase().includes("personaje")
                    ) {
                      charsSet.add(a.attributeValue.name);
                    }
                  }
                }
                const chars = Array.from(charsSet);

                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-500">
                      #{p.id} (PS:{p.legacyId})
                    </td>
                    <td className="px-4 py-3">
                      <Link href={adminUrl(`/products/${p.id}`)} className="block">
                        <img
                          src={img}
                          alt={p.name}
                          className="w-11 h-11 rounded-lg object-contain border border-slate-200 bg-white hover:border-brand-500 transition"
                        />
                      </Link>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <Link
                        href={adminUrl(`/products/${p.id}`)}
                        className="block font-bold text-slate-900 hover:text-brand-700 hover:underline truncate"
                      >
                        {p.name}
                      </Link>
                      {chars.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {chars.slice(0, 3).map((c) => (
                            <span
                              key={c}
                              className="inline-block bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold px-1.5 py-0.5 rounded"
                            >
                              🎭 {c}
                            </span>
                          ))}
                          {chars.length > 3 && (
                            <span className="text-[10px] text-slate-400 font-bold">
                              +{chars.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.defaultCategory?.name || "-"}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      <div>{p.sku || "-"}</div>
                      <div className="text-[10px] text-slate-400">{p.ean13 || ""}</div>
                    </td>
                    <td className="px-4 py-3 font-medium">{base.toFixed(2)} €</td>
                    <td className="px-4 py-3">
                      <span className="font-extrabold text-brand-600">{pvp} €</span>
                      {p.onSale && (
                        <span className="ml-1.5 inline-block bg-red-100 text-red-700 text-[9px] font-extrabold px-1.5 py-0.5 rounded">
                          OFERTA
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold">
                      <span className={p.stock > 0 ? "text-emerald-700" : "text-red-600"}>
                        {p.stock} uds
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {p.active ? "Activo" : "Oculto"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={adminUrl(`/products/${p.id}`)}
                          className="bg-slate-900 hover:bg-brand-600 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition"
                        >
                          ✏️ Editar
                        </Link>
                        <Link
                          href={getProductUrl(p)}
                          target="_blank"
                          className="text-slate-500 hover:text-brand-600 font-bold text-[11px]"
                        >
                          Ver →
                        </Link>
                        <AdminDeleteProductButton
                          csrfToken={csrfToken}
                          productId={p.id}
                          productName={p.name}
                          compact
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={`${adminUrl("/products")}?page=${page - 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }${sort ? `&sort=${encodeURIComponent(sort)}` : ""}`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={`${adminUrl("/products")}?page=${page + 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }${sort ? `&sort=${encodeURIComponent(sort)}` : ""}`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  Siguiente →
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
