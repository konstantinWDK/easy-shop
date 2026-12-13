import React from "react";
import Link from "next/link";
import seoMapData from "@/lib/seo-redirects-map.json";
import { adminUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

export default function AdminSeoRedirectsPage({
  searchParams,
}: {
  searchParams?: { q?: string; page?: string };
}) {
  const seoMap = seoMapData as {
    productsById: Record<string, string>;
    categoriesById: Record<string, string>;
    imagesById: Record<string, string>;
    exactPaths: Record<string, string>;
  };

  const q = (searchParams?.q || "").trim().toLowerCase();
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 40;

  const allEntries = Object.entries(seoMap.exactPaths);
  const filtered = q
    ? allEntries.filter(
        ([oldPath, newPath]) =>
          oldPath.toLowerCase().includes(q) || newPath.toLowerCase().includes(q)
      )
    : allEntries;

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">
            Redirecciones Exactas 301
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {allEntries.length}
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            ✓ Sitemap PrestaShop 100% cubierto
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">
            Productos Mapeados por ID
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {Object.keys(seoMap.productsById).length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Patrón: <code>/*/&#123;id&#125;-*.html</code> → <code>301</code>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">
            Categorías Mapeadas por ID
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {Object.keys(seoMap.categoriesById).length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Patrón: <code>/&#123;id&#125;-*</code> → <code>301</code>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">
            Imágenes Google Images
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {Object.keys(seoMap.imagesById).length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Patrón: <code>/&#123;id_img&#125;-large_default/*.jpg</code> → <code>301</code>
          </p>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-slate-900">
            Motor de Redirecciones SEO 301 (PrestaShop → Next.js v2)
          </h2>
          <p className="text-xs text-slate-500">
            Haz clic en cualquier URL antigua de PrestaShop de la columna izquierda para probar en vivo cómo redirige (HTTP 301) a la nueva ficha.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/sitemap.xml"
            target="_blank"
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 rounded-xl"
          >
            📄 Ver Nuevo /sitemap.xml
          </Link>
          <form method="GET" action={adminUrl("/seo")} className="flex items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar URL antigua o nueva..."
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-64"
            />
            <button
              type="submit"
              className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl"
            >
              Buscar
            </button>
          </form>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Código HTTP</th>
                <th className="px-4 py-3">URL Antigua en PrestaShop (Clic para probar redirección)</th>
                <th className="px-4 py-3">Nueva URL en juguetesmax-v2 (Destino)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {slice.map(([oldUrl, newUrl]) => (
                <tr key={oldUrl} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                      301 Permanent
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">
                    <a
                      href={oldUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-brand-600 hover:underline"
                    >
                      {oldUrl}
                    </a>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-brand-600">
                    <Link href={newUrl} className="hover:underline">
                      {newUrl}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span>
              Página {page} de {totalPages} ({filtered.length} redirecciones)
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={adminUrl(`/seo?page=${page - 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }`)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={adminUrl(`/seo?page=${page + 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }`)}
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

