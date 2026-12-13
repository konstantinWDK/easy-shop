"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminUrl } from "@/lib/urls";

interface CategoryOption {
  id: number;
  name: string;
  path: string;
  parentId: number | null;
  depth: number;
  hasChildren: boolean;
  productCount: number;
}

interface PreviewRow {
  id: number;
  name: string;
  sku: string | null;
  active: boolean;
  categoryName: string;
  variantCount: number;
  currentExcl: number;
  currentIncl: number;
  newIncl: number;
  newExcl: number;
  diffIncl: number;
}

interface SearchHit {
  id: number;
  name: string;
  sku: string | null;
  active: boolean;
  priceIncl: number;
}

export function AdminPricesClient({
  csrfToken,
  categories,
}: {
  csrfToken: string;
  categories: CategoryOption[];
}) {
  const router = useRouter();

  // Reglas de selección
  const [scope, setScope] = useState<"category" | "products" | "all">("category");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>(() =>
    categories[0]?.id ? [categories[0].id] : []
  );
  const [catFilter, setCatFilter] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(() => new Set());
  const [includeSubcategories, setIncludeSubcategories] = useState(true);
  const [productQuery, setProductQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<SearchHit[]>([]);
  const [onlyActive, setOnlyActive] = useState(true);
  const [minPriceIncl, setMinPriceIncl] = useState("");
  const [maxPriceIncl, setMaxPriceIncl] = useState("");

  // Regla de cambio de precio
  const [mode, setMode] = useState<"percent" | "amount_incl">("percent");
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [amountInput, setAmountInput] = useState("10");
  const [rounding, setRounding] = useState<"none" | "99" | "95" | "90" | "integer">("none");
  const [adjustVariants, setAdjustVariants] = useState(true);

  // Vista previa y estado
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [applying, setApplying] = useState(false);
  const [totalMatched, setTotalMatched] = useState<number | null>(null);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const signedValue = () => {
    const n = Math.abs(Number(amountInput) || 0);
    return direction === "down" ? -n : n;
  };

  const buildPayload = () => ({
    filter: {
      scope,
      categoryIds: scope === "category" ? selectedCategoryIds : undefined,
      includeSubcategories,
      productQuery: scope === "products" ? productQuery : undefined,
      productIds: scope === "products" ? selectedProducts.map((p) => p.id) : undefined,
      onlyActive,
      minPriceIncl: minPriceIncl.trim() !== "" ? Number(minPriceIncl) : null,
      maxPriceIncl: maxPriceIncl.trim() !== "" ? Number(maxPriceIncl) : null,
    },
    adjustment: {
      mode,
      value: signedValue(),
      rounding,
      adjustVariants,
    },
  });

  async function searchProducts() {
    if (!searchTerm.trim()) return;
    setSearching(true);
    setError("");
    try {
      const res = await fetch("/api/admin/prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "search_products", q: searchTerm.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error buscando productos");
      setSearchResults(data.products || []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  }

  function toggleSelectedProduct(hit: SearchHit) {
    setSelectedProducts((prev) =>
      prev.some((p) => p.id === hit.id) ? prev.filter((p) => p.id !== hit.id) : [...prev, hit]
    );
  }

  async function handlePreview(e?: React.FormEvent) {
    e?.preventDefault();
    setLoadingPreview(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "preview", ...buildPayload() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error calculando vista previa");
      setTotalMatched(data.totalMatched ?? 0);
      setPreviewRows(data.preview || []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleApply() {
    const count = totalMatched ?? 0;
    if (count === 0) return;
    const label =
      mode === "percent"
        ? `${direction === "up" ? "+" : "-"}${Math.abs(Number(amountInput) || 0)}%`
        : `${direction === "up" ? "+" : "-"}${Math.abs(Number(amountInput) || 0).toFixed(2)} €`;
    if (
      !window.confirm(
        `¿Aplicar el cambio de precio (${label}) a ${count} producto(s)? Esta acción actualiza los precios reales en la tienda.`
      )
    ) {
      return;
    }
    setApplying(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "apply", ...buildPayload() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error aplicando precios");
      setMessage(data.message || `✓ Actualizados ${data.updatedCount} productos.`);
      router.refresh();
      await handlePreview();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handlePreview} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* 1. Reglas de selección */}
        <section className="xl:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-black text-slate-900">1. Reglas de Selección (Dónde aplicar)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Elige si quieres aplicarlo a una categoría, a productos concretos o a toda la tienda, y filtra por rango de PVP actual.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "category" as const, label: "📂 Por Categoría" },
              { id: "products" as const, label: "🧸 Productos concretos" },
              { id: "all" as const, label: "🌐 Toda la tienda" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  setTotalMatched(null);
                  setPreviewRows([]);
                }}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border transition ${
                  scope === tab.id
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {scope === "category" && (
            <div className="space-y-3 bg-slate-50 rounded-2xl p-4 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  Categorías seleccionadas ({selectedCategoryIds.length})
                </label>
                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryIds(categories.map((c) => c.id))}
                    className="text-brand-600 hover:underline"
                  >
                    Seleccionar todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryIds([])}
                    className="text-red-600 hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
              </div>
              <input
                type="search"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                placeholder="Filtrar categorías por nombre…"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <div className="max-h-64 overflow-y-auto bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
                {(() => {
                  const q = catFilter.trim().toLowerCase();
                  const byId = new Map(categories.map((x) => [x.id, x]));
                  const isHiddenByCollapse = (c: CategoryOption) => {
                    if (q) return false;
                    let pid = c.parentId;
                    let guard = 0;
                    while (pid && guard++ < 10) {
                      if (collapsedIds.has(pid)) return true;
                      pid = byId.get(pid)?.parentId ?? null;
                    }
                    return false;
                  };
                  return categories
                    .filter((c) => {
                      if (q) return c.path.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
                      return !isHiddenByCollapse(c);
                    })
                    .map((c) => {
                      const checked = selectedCategoryIds.includes(c.id);
                      const isCollapsed = collapsedIds.has(c.id);
                      return (
                        <div
                          key={c.id}
                          style={{ paddingLeft: q ? 12 : c.depth * 20 + 12 }}
                          className={`flex items-center justify-between gap-2 pr-3 py-2 text-xs hover:bg-slate-50 ${
                            checked ? "bg-purple-50/60" : ""
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!q && c.hasChildren ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setCollapsedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(c.id)) next.delete(c.id);
                                    else next.add(c.id);
                                    return next;
                                  })
                                }
                                className="w-4 h-4 grid place-items-center text-slate-400 hover:text-slate-700 shrink-0"
                                title={isCollapsed ? "Expandir subcategorías" : "Contraer subcategorías"}
                              >
                                {isCollapsed ? "▸" : "▾"}
                              </button>
                            ) : (
                              <span className="w-4 text-center text-slate-300 shrink-0">
                                {c.depth > 0 ? "└" : ""}
                              </span>
                            )}
                            <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedCategoryIds((prev) =>
                                    prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                                  )
                                }
                              />
                              <span
                                className={`truncate ${
                                  c.depth === 0
                                    ? "font-extrabold text-slate-900"
                                    : c.depth === 1
                                    ? "font-semibold text-slate-800"
                                    : "font-normal text-slate-600"
                                }`}
                              >
                                {q ? c.path : c.name}
                              </span>
                            </label>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 shrink-0">
                            {c.productCount} prod.
                          </span>
                        </div>
                      );
                    });
                })()}
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSubcategories}
                  onChange={(e) => setIncludeSubcategories(e.target.checked)}
                />
                Incluir también todas las subcategorías hijas
              </label>
            </div>
          )}

          {scope === "products" && (
            <div className="space-y-3 bg-slate-50 rounded-2xl p-4 border border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Buscar productos por nombre, ID o referencia SKU
                </label>
                <div className="flex gap-2">
                  <input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void searchProducts();
                      }
                    }}
                    placeholder="Ej. Dino GoGo, Goku, 1122..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={searchProducts}
                    disabled={searching || !searchTerm.trim()}
                    className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    {searching ? "…" : "Buscar"}
                  </button>
                </div>
              </div>

              {searchResults.length > 0 && (
                <div className="max-h-44 overflow-y-auto bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {searchResults.map((hit) => {
                    const checked = selectedProducts.some((p) => p.id === hit.id);
                    return (
                      <label
                        key={hit.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectedProduct(hit)}
                          />
                          <span className="font-mono text-[10px] text-slate-400">#{hit.id}</span>
                          <span className="font-semibold text-slate-800 truncate">{hit.name}</span>
                        </span>
                        <span className="font-bold text-slate-700 shrink-0">{hit.priceIncl.toFixed(2)} €</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {selectedProducts.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>Seleccionados ({selectedProducts.length}):</span>
                    <button
                      type="button"
                      onClick={() => setSelectedProducts([])}
                      className="text-red-600 hover:underline"
                    >
                      Limpiar selección
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProducts.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 bg-purple-100 text-purple-900 text-[11px] font-bold px-2.5 py-1 rounded-full"
                      >
                        #{p.id} {p.name.slice(0, 28)}
                        <button
                          type="button"
                          onClick={() => toggleSelectedProduct(p)}
                          className="text-purple-700 hover:text-red-700 ml-0.5"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  O pega lista directa de IDs / SKUs separados por comas o espacios:
                </label>
                <textarea
                  rows={2}
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="1122, 1123, 1124, AE-625241-001"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
          )}

          {/* Rango de precios */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">PVP actual mínimo (€)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={minPriceIncl}
                onChange={(e) => setMinPriceIncl(e.target.value)}
                placeholder="Sin mínimo"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">PVP actual máximo (€)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={maxPriceIncl}
                onChange={(e) => setMaxPriceIncl(e.target.value)}
                placeholder="Sin máximo"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyActive}
                  onChange={(e) => setOnlyActive(e.target.checked)}
                />
                Solo productos activos
              </label>
            </div>
          </div>
        </section>

        {/* 2. Ajuste a aplicar */}
        <section className="xl:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-black text-slate-900">2. Regla de Cambio de Precio</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sube o baja los precios por porcentaje (%) o cantidad fija en euros (€ PVP).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection("up")}
                className={`py-2.5 rounded-xl text-xs font-extrabold border transition ${
                  direction === "up"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                📈 Subir precio (+)
              </button>
              <button
                type="button"
                onClick={() => setDirection("down")}
                className={`py-2.5 rounded-xl text-xs font-extrabold border transition ${
                  direction === "down"
                    ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                📉 Bajar precio (−)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de ajuste</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "percent" | "amount_incl")}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="percent">Porcentaje (%)</option>
                  <option value="amount_incl">Cantidad fija (€ PVP)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Valor ({mode === "percent" ? "%" : "€ PVP"})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Redondeo comercial</label>
              <select
                value={rounding}
                onChange={(e) => setRounding(e.target.value as any)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="none">Exacto al céntimo (ej. 36,97 €)</option>
                <option value="99">Terminar en ,99 € (ej. 36,99 €)</option>
                <option value="95">Terminar en ,95 € (ej. 36,95 €)</option>
                <option value="90">Terminar en ,90 € (ej. 36,90 €)</option>
                <option value="integer">Euro entero (ej. 37,00 €)</option>
              </select>
            </div>

            {mode === "percent" && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustVariants}
                  onChange={(e) => setAdjustVariants(e.target.checked)}
                />
                Escalar también los suplementos de combinaciones (%)
              </label>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={loadingPreview}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold py-3 rounded-xl shadow transition"
            >
              {loadingPreview ? "Calculando vista previa…" : "🔍 Previsualizar cambios"}
            </button>
            {totalMatched !== null && totalMatched > 0 && (
              <button
                type="button"
                onClick={handleApply}
                disabled={applying}
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-extrabold py-3 rounded-xl shadow transition"
              >
                {applying
                  ? "Aplicando cambios…"
                  : `⚡ Aplicar cambio a ${totalMatched} producto(s)`}
              </button>
            )}
          </div>
        </section>
      </form>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
          ⚠️ {error}
        </div>
      )}
      {message && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
          {message}
        </div>
      )}

      {/* 3. Tabla de Vista Previa */}
      {totalMatched !== null && (
        <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Vista Previa ({totalMatched} producto(s) encontrados)
              </h3>
              {totalMatched > previewRows.length && (
                <p className="text-[11px] text-slate-500">
                  Mostrando los primeros {previewRows.length} de {totalMatched}. Al aplicar se actualizarán todos.
                </p>
              )}
            </div>
          </div>

          {previewRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Ningún producto cumple las reglas seleccionadas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left">ID / Ref</th>
                    <th className="px-4 py-3 text-left">Producto</th>
                    <th className="px-4 py-3 text-left">Categoría</th>
                    <th className="px-4 py-3 text-right">PVP Actual</th>
                    <th className="px-4 py-3 text-right">Nuevo PVP</th>
                    <th className="px-4 py-3 text-right">Diferencia</th>
                    <th className="px-4 py-3 text-right">Base s/IVA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        #{row.id}
                        {row.sku ? <span className="block text-[10px]">{row.sku}</span> : null}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        <Link href={adminUrl(`/products/${row.id}`)} className="hover:text-brand-600 hover:underline">
                          {row.name}
                        </Link>
                        {row.variantCount > 0 && (
                          <span className="ml-1.5 text-[10px] text-purple-700 font-bold">
                            ({row.variantCount} comb.)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{row.categoryName}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-600 whitespace-nowrap">
                        {row.currentIncl.toFixed(2)} €
                      </td>
                      <td className="px-4 py-2.5 text-right font-black text-slate-900 whitespace-nowrap">
                        {row.newIncl.toFixed(2)} €
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${
                          row.diffIncl >= 0 ? "text-emerald-700" : "text-amber-700"
                        }`}
                      >
                        {row.diffIncl >= 0 ? "+" : ""}
                        {row.diffIncl.toFixed(2)} €
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                        {row.newExcl.toFixed(3)} €
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
