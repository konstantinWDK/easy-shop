"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

interface CatalogRule {
  id: number;
  name: string;
  /** «Categoría: Figuras de acción» o «Producto #123: Nombre» */
  target: string;
  reductionType: "percentage" | "amount";
  reductionValue: number;
  active: boolean;
  /** activa y dentro de fechas: se está aplicando ahora mismo en la tienda */
  live: boolean;
  startsAt: string;
  endsAt: string;
}

interface CartRule {
  id: number;
  name: string;
  code: string;
  description: string;
  reductionPercent: number;
  reductionAmount: number;
  minimumAmount: number;
  quantityAvailable: number;
  active: boolean;
  endsAt: string;
}

interface CategoryItem {
  id: number;
  name: string;
}

export function AdminDiscountsClient({
  csrfToken,
  catalogRules,
  cartRules,
  categories,
}: {
  csrfToken: string;
  catalogRules: CatalogRule[];
  cartRules: CartRule[];
  categories: CategoryItem[];
}) {
  const router = useRouter();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Bulk price change state
  const [bulkCatId, setBulkCatId] = useState<number>(10);
  const [bulkPercent, setBulkPercent] = useState<number>(-10);
  const [bulkMarkOnSale, setBulkMarkOnSale] = useState<boolean>(true);

  // New catalog rule state
  const [catRuleName, setCatRuleName] = useState("");
  const [catRuleCategoryId, setCatRuleCategoryId] = useState<number>(10);
  const [catRuleValue, setCatRuleValue] = useState<number>(15);
  const [catRuleEnds, setCatRuleEnds] = useState("");
  const [catRuleStarts, setCatRuleStarts] = useState("");
  const [catRuleTarget, setCatRuleTarget] = useState<"category" | "product">("category");
  const [catRuleProduct, setCatRuleProduct] = useState("");
  const [catRuleType, setCatRuleType] = useState<"percentage" | "amount">("percentage");

  // New coupon state
  const [couponName, setCouponName] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponPercent, setCouponPercent] = useState<number>(10);
  const [couponAmount, setCouponAmount] = useState<number>(0);
  const [couponQty, setCouponQty] = useState<number>(100);
  const [couponEnds, setCouponEnds] = useState("2027-12-31");

  async function callApi(payload: Record<string, unknown>, successText: string) {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || "Error al ejecutar la operación.");
      } else {
        setStatusMsg(
          data.updatedCount !== undefined
            ? `${successText} (${data.updatedCount} productos actualizados)`
            : successText
        );
        router.refresh();
      }
    } catch {
      setStatusMsg("Error de red al comunicarse con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {statusMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      {/* 1. Modificador Masivo de Precios y Ofertas en Base de Datos */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div>
          <span className="inline-block bg-brand-50 text-brand-700 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
            Herramienta de Precios en Lote
          </span>
          <h3 className="text-base font-extrabold text-slate-900 mt-1">
            ⚡ Modificación Masiva de Precios / Descuentos por Categoría
          </h3>
          <p className="text-xs text-slate-500">
            Aplica un porcentaje de descuento (ej. <code>-15%</code>) o incremento (ej.{" "}
            <code>+5%</code>) directamente sobre los precios de todos los productos de una categoría
            y activa la etiqueta <strong>«¡Oferta!»</strong>.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            callApi(
              {
                action: "bulk_price_adjustment",
                categoryId: bulkCatId,
                percentChange: Number(bulkPercent),
                markOnSale: bulkMarkOnSale,
              },
              "Precios actualizados correctamente"
            );
          }}
          className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end pt-2"
        >
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">Categoría Objetivo</label>
            <select
              value={bulkCatId}
              onChange={(e) => setBulkCatId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value={0}>Todas las categorías (Todo el catálogo)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.id} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Variación % (Negativo = Descuento)
            </label>
            <input
              type="number"
              step="0.5"
              min={-80}
              max={200}
              value={bulkPercent}
              onChange={(e) => setBulkPercent(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkMarkOnSale}
              onChange={(e) => setBulkMarkOnSale(e.target.checked)}
              className="h-4 w-4 rounded accent-brand-600"
            />
            Marcar con etiqueta «¡Oferta!»
          </label>

          <button
            type="submit"
            disabled={loading}
            className="bg-brand-600 hover:bg-brand-500 text-white font-extrabold py-2.5 px-4 rounded-xl text-xs shadow transition"
          >
            Aplicar a los Productos →
          </button>
        </form>
      </section>

      {/* 2. Rebajas de catálogo: precio rebajado con el anterior tachado (como specific_price de PrestaShop) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            🏷️ Rebajas de productos y categorías ({catalogRules.length})
          </h3>
          <p className="text-xs text-slate-500">
            El cliente ve el precio rebajado, el anterior <s>tachado</s> y el % en las tarjetas, la ficha y el carrito, y se cobra
            el precio rebajado. Si un producto tiene rebaja propia, manda sobre la de su categoría (no se suman).
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Se aplica a</th>
                <th className="px-4 py-3">Descuento</th>
                <th className="px-4 py-3">Vigencia</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {catalogRules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-slate-900">{rule.name}</td>
                  <td className="px-4 py-3 text-slate-600">{rule.target}</td>
                  <td className="px-4 py-3 font-extrabold text-red-600">
                    -{rule.reductionValue}
                    {rule.reductionType === "percentage" ? " %" : " €"}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {rule.startsAt || "ya"} → {rule.endsAt || "sin fin"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        rule.live ? "bg-emerald-100 text-emerald-800" : rule.active ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {rule.live ? "Aplicándose" : rule.active ? "Fuera de fechas" : "Pausada"}
                    </span>
                  </td>
                  <td className="px-4 py-3 space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => callApi({ action: "toggle_catalog_rule", id: rule.id }, "Estado de la rebaja actualizado")}
                      className="text-xs font-bold text-brand-600 hover:underline"
                    >
                      {rule.active ? "Pausar" : "Activar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Borrar la rebaja «${rule.name}»? Los precios vuelven a ser los normales.`))
                          callApi({ action: "delete_catalog_rule", id: rule.id }, "Rebaja borrada");
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-red-600 hover:underline"
                    >
                      Borrar
                    </button>
                  </td>
                </tr>
              ))}
              {catalogRules.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Todavía no hay rebajas. Crea una abajo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Nueva rebaja */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            callApi(
              {
                action: "create_catalog_rule",
                name: catRuleName,
                target: catRuleTarget,
                ...(catRuleTarget === "category" ? { categoryId: catRuleCategoryId } : { product: catRuleProduct.trim() }),
                reductionType: catRuleType,
                reductionValue: Number(catRuleValue),
                ...(catRuleStarts ? { startsAt: catRuleStarts } : {}),
                ...(catRuleEnds ? { endsAt: catRuleEnds } : {}),
              },
              "Rebaja creada: ya se ve en la tienda"
            );
            setCatRuleName("");
            setCatRuleProduct("");
          }}
          className="pt-4 border-t border-slate-100 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 items-end"
        >
          <div className="space-y-1 col-span-2">
            <label className="block text-[11px] font-bold text-slate-600">Nombre de la rebaja</label>
            <input
              type="text"
              required
              value={catRuleName}
              onChange={(e) => setCatRuleName(e.target.value)}
              placeholder="Ej: Rebajas Anime 20%"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Aplicar a</label>
            <select
              value={catRuleTarget}
              onChange={(e) => setCatRuleTarget(e.target.value as "category" | "product")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="category">Una categoría</option>
              <option value="product">Un producto</option>
            </select>
          </div>
          <div className="space-y-1 col-span-2 xl:col-span-1">
            {catRuleTarget === "category" ? (
              <>
                <label className="block text-[11px] font-bold text-slate-600">Categoría</label>
                <select
                  value={catRuleCategoryId}
                  onChange={(e) => setCatRuleCategoryId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label className="block text-[11px] font-bold text-slate-600">Producto (ID o referencia)</label>
                <input
                  type="text"
                  required
                  value={catRuleProduct}
                  onChange={(e) => setCatRuleProduct(e.target.value)}
                  placeholder="Ej: 1383"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </>
            )}
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Descuento</label>
            <div className="flex gap-1">
              <input
                type="number"
                min={0.01}
                step="0.01"
                max={catRuleType === "percentage" ? 90 : 500}
                required
                value={catRuleValue}
                onChange={(e) => setCatRuleValue(Number(e.target.value))}
                className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={catRuleType}
                onChange={(e) => setCatRuleType(e.target.value as "percentage" | "amount")}
                className="rounded-xl border border-slate-300 px-2 py-2 text-xs bg-white"
                aria-label="Tipo de descuento"
              >
                <option value="percentage">%</option>
                <option value="amount">€</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Desde (opcional)</label>
            <input type="date" value={catRuleStarts} onChange={(e) => setCatRuleStarts(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Hasta (opcional)</label>
            <input type="date" value={catRuleEnds} onChange={(e) => setCatRuleEnds(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <button type="submit" disabled={loading} className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-4 rounded-xl text-xs">
            + Crear rebaja
          </button>
        </form>
      </section>

      {/* 3. Cupones y Reglas de Carrito (mlic_cart_rule) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            🎟️ Cupones y Reglas de Carrito ({cartRules.length})
          </h3>
          <p className="text-xs text-slate-500">
            Códigos promocionales y ofertas 3x2 / 2ª unidad al 50% migrados de{" "}
            <code>mlic_cart_rule</code>
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Código Cupón</th>
                <th className="px-4 py-3">Nombre / Promoción</th>
                <th className="px-4 py-3">Descuento</th>
                <th className="px-4 py-3">Usos Disp.</th>
                <th className="px-4 py-3">Vence</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cartRules.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className="font-mono font-extrabold bg-purple-50 text-purple-800 border border-purple-200 px-2.5 py-1 rounded-lg">
                      {c.code}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.description}</div>
                  </td>
                  <td className="px-4 py-3 font-extrabold text-emerald-700">
                    {c.reductionPercent > 0
                      ? `-${c.reductionPercent}%`
                      : `-${c.reductionAmount.toFixed(2)} €`}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.quantityAvailable}</td>
                  <td className="px-4 py-3 text-slate-500">{c.endsAt}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        c.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {c.active ? "Activo" : "Expirado/Inactivo"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        callApi(
                          { action: "toggle_cart_rule", id: c.id },
                          "Estado del cupón actualizado"
                        )
                      }
                      className="text-xs font-bold text-brand-600 hover:underline"
                    >
                      {c.active ? "Desactivar" : "Activar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Formulario para crear nuevo cupón */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            callApi(
              {
                action: "create_cart_rule",
                name: couponName,
                code: couponCode,
                reductionPercent: Number(couponPercent),
                reductionAmount: Number(couponAmount),
                quantityAvailable: Number(couponQty),
                endsAt: couponEnds,
              },
              "Nuevo cupón de descuento creado"
            );
            setCouponName("");
            setCouponCode("");
          }}
          className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
        >
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Nombre Promoción</label>
            <input
              type="text"
              required
              value={couponName}
              onChange={(e) => setCouponName(e.target.value)}
              placeholder="Ej: Cupón Navidad"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Código Cupón</label>
            <input
              type="text"
              required
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="NAVIDAD10"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">% Dto.</label>
            <input
              type="number"
              min={0}
              max={100}
              value={couponPercent}
              onChange={(e) => setCouponPercent(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Importe € Dto.</label>
            <input
              type="number"
              step="0.01"
              min={0}
              value={couponAmount}
              onChange={(e) => setCouponAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">Usos</label>
            <input
              type="number"
              min={1}
              value={couponQty}
              onChange={(e) => setCouponQty(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-4 rounded-xl text-xs"
          >
            + Crear Cupón
          </button>
        </form>
      </section>
    </div>
  );
}

