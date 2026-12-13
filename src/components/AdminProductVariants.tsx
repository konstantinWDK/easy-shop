"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import pokemonIcons from "@/lib/pokemon-icons.json";

export interface AttrGroup {
  id: number;
  name: string;
  values: Array<{ id: number; name: string; color: string | null }>;
}
export interface VariantRow {
  id: number;
  attributeValueIds: number[];
  priceImpactIncl: number;
  stock: number;
  sku: string;
  ean13: string;
  isDefault: boolean;
  imageId?: number | null;
}
export interface ProductImageOption {
  id: number;
  url: string;
  isCover: boolean;
}

async function api(csrfToken: string, body: object) {
  const res = await fetch("/api/admin/products/variants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Error");
  return data;
}

const EMPTY: VariantRow = { id: 0, attributeValueIds: [], priceImpactIncl: 0, stock: 0, sku: "", ean13: "", isDefault: false };

/** Combinaciones del producto: atributos, suplemento de precio, stock, referencias. */
export function AdminProductVariants({
  csrfToken,
  productId,
  basePriceIncl,
  groups,
  variants,
  productImages = [],
  syncedFromPrestaShop,
}: {
  csrfToken: string;
  productId: number;
  basePriceIncl: number;
  groups: AttrGroup[];
  variants: VariantRow[];
  productImages?: ProductImageOption[];
  syncedFromPrestaShop: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<VariantRow[]>(variants);
  const [gallery, setGallery] = useState<ProductImageOption[]>(productImages);
  const [edit, setEdit] = useState<VariantRow | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const valueById = useMemo(() => {
    const m = new Map<number, { name: string; group: string; groupId: number }>();
    for (const g of groups) for (const v of g.values) m.set(v.id, { name: v.name, group: g.name, groupId: g.id });
    return m;
  }, [groups]);
  // Grupos que usa ya el producto (se muestran primero al editar).
  const usedGroupIds = useMemo(() => new Set(rows.flatMap((r) => r.attributeValueIds.map((id) => valueById.get(id)?.groupId))), [rows, valueById]);
  const [extraGroups, setExtraGroups] = useState<number[]>([]);
  const shownGroups = groups.filter((g) => usedGroupIds.has(g.id) || extraGroups.includes(g.id));

  const label = (r: VariantRow) =>
    r.attributeValueIds
      .map((id) => valueById.get(id))
      .filter(Boolean)
      .map((v) => `${v!.group}: ${v!.name}`)
      .join(" / ") || "Sin atributos";

  function setValue(groupId: number, valueId: number | null) {
    if (!edit) return;
    const others = edit.attributeValueIds.filter((id) => valueById.get(id)?.groupId !== groupId);
    setEdit({ ...edit, attributeValueIds: valueId ? [...others, valueId] : others });
  }

  async function newValue(groupId: number) {
    const name = window.prompt("Nombre del nuevo valor:");
    if (!name?.trim()) return;
    try {
      await api(csrfToken, { action: "add_value", groupId, name: name.trim() });
      setMsg("Valor creado. Recargando…");
      router.refresh();
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    }
  }

  async function newGroup() {
    const name = window.prompt("Nombre del nuevo grupo de atributos (ej. Material, Escala, Edición):");
    if (!name?.trim()) return;
    try {
      const res = await api(csrfToken, { action: "add_group", name: name.trim() });
      if (res?.id) setExtraGroups((x) => (x.includes(res.id) ? x : [...x, res.id]));
      setMsg("Grupo de atributos creado. Recargando…");
      router.refresh();
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    }
  }

  async function save() {
    if (!edit) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await api(csrfToken, {
        action: "save_variant",
        productId,
        variantId: edit.id || undefined,
        attributeValueIds: edit.attributeValueIds,
        priceImpactIncl: Number(edit.priceImpactIncl) || 0,
        stock: Math.round(Number(edit.stock) || 0),
        sku: edit.sku || null,
        ean13: edit.ean13 || null,
        isDefault: edit.isDefault,
      });
      const saved = { ...edit, id: r.variantId };
      if (edit.imageId !== undefined) {
        await api(csrfToken, {
          action: "set_variant_image",
          productId,
          variantId: r.variantId,
          imageId: edit.imageId || null,
        });
      }
      setRows((prev) => {
        const list = prev.map((x) => (saved.isDefault ? { ...x, isDefault: false } : x));
        return edit.id ? list.map((x) => (x.id === edit.id ? saved : x)) : [...list, saved];
      });
      setEdit(null);
      setMsg("Combinación guardada ✓");
      router.refresh();
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: VariantRow) {
    if (!window.confirm(`¿Borrar la combinación "${label(r)}"? Los pedidos antiguos la conservan por nombre.`)) return;
    setBusy(true);
    try {
      await api(csrfToken, { action: "delete_variant", productId, variantId: r.id });
      setRows((prev) => prev.filter((x) => x.id !== r.id));
      setMsg("Borrada ✓");
      router.refresh();
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const input = "rounded-lg border border-slate-300 px-2 py-1.5 text-xs";
  return (
    <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">🎨 Combinaciones y atributos ({rows.length})</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={newGroup}
            className="border border-purple-300 text-purple-800 hover:bg-purple-50 text-xs font-bold px-3 py-1.5 rounded-lg"
          >
            + Nuevo grupo de atributos
          </button>
          <button onClick={() => setEdit({ ...EMPTY, isDefault: rows.length === 0 })} className="bg-purple-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg">
            + Añadir combinación
          </button>
        </div>
      </div>
      {syncedFromPrestaShop && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Mientras PrestaShop sea la tienda principal, <code>sync:catalog</code> vuelve a poner el precio y el stock de PrestaShop en las
          combinaciones que vienen de allí. Los atributos, referencias y combinaciones nuevas no se tocan.
        </p>
      )}

      {rows.length === 0 && !edit && <p className="text-xs text-slate-400">Producto sin combinaciones (se vende tal cual).</p>}
      {rows.length > 0 && (
        <table className="w-full text-xs">
          <thead className="text-[10px] uppercase text-slate-400 text-left">
            <tr>
              <th className="pb-2">Combinación</th>
              <th className="pb-2 text-right">PVP</th>
              <th className="pb-2 text-right">Stock</th>
              <th className="pb-2">Ref.</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className={edit?.id === r.id ? "bg-purple-50" : ""}>
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    {r.imageId && gallery.find((g) => g.id === r.imageId) && (
                      <img
                        src={gallery.find((g) => g.id === r.imageId)!.url}
                        alt=""
                        className="w-7 h-7 rounded border border-slate-200 object-contain bg-white shrink-0"
                      />
                    )}
                    <div>
                      {r.isDefault && <span className="mr-1 text-amber-500" title="Por defecto">★</span>}
                      <span className="font-semibold text-slate-800">{label(r)}</span>
                    </div>
                  </div>
                </td>
                <td className="py-2 text-right">
                  {(basePriceIncl + r.priceImpactIncl).toFixed(2)} €
                  {r.priceImpactIncl !== 0 && (
                    <span className="block text-[10px] text-slate-400">
                      {r.priceImpactIncl > 0 ? "+" : ""}
                      {r.priceImpactIncl.toFixed(2)}
                    </span>
                  )}
                </td>
                <td className={`py-2 text-right font-bold ${r.stock > 0 ? "text-emerald-700" : "text-red-600"}`}>{r.stock}</td>
                <td className="py-2 text-slate-500">{r.sku || "—"}</td>
                <td className="py-2 text-right whitespace-nowrap">
                  <button onClick={() => setEdit({ ...r })} className="font-bold text-brand-600 hover:underline mr-3">
                    Editar
                  </button>
                  <button onClick={() => remove(r)} disabled={busy} className="text-red-600 hover:underline">
                    Borrar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {edit && (
        <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-3 text-xs">
          <p className="font-extrabold text-slate-800">{edit.id ? "Editar combinación" : "Nueva combinación"}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {shownGroups.map((g) => {
              const current = edit.attributeValueIds.find((id) => valueById.get(id)?.groupId === g.id) ?? "";
              const currentVal = current ? g.values.find((v) => v.id === Number(current)) : undefined;
              const currentIcon = currentVal
                ? (currentVal.color && (currentVal.color.startsWith("/") || currentVal.color.startsWith("http"))
                    ? currentVal.color
                    : (pokemonIcons as Record<string, string>)[currentVal.name.toLowerCase()] || null)
                : null;
              return (
                <div key={g.id} className="block space-y-1">
                  <span className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                    {g.name}
                    <button type="button" onClick={() => newValue(g.id)} className="normal-case font-bold text-purple-700 hover:underline">
                      + nuevo valor
                    </button>
                  </span>
                  <select value={current} onChange={(e) => setValue(g.id, e.target.value ? Number(e.target.value) : null)} className={`w-full ${input}`}>
                    <option value="">— sin {g.name.toLowerCase()} —</option>
                    {g.values.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  {currentVal && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="flex items-center gap-1.5 text-[10px] text-slate-600">
                        {currentIcon && (
                          <img src={currentIcon} alt="" className="w-5 h-5 object-contain rounded border border-slate-200 bg-white" />
                        )}
                        <span className="truncate">{currentIcon ? "Icono activo" : "Sin icono"}</span>
                      </span>
                      <label className="text-[10px] font-bold text-purple-700 hover:underline cursor-pointer shrink-0">
                        🖼️ Cambiar icono
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setBusy(true);
                            setMsg("");
                            try {
                              const fd = new FormData();
                              fd.append("csrfToken", csrfToken);
                              fd.append("valueId", String(currentVal.id));
                              fd.append("file", file);
                              const res = await fetch("/api/admin/attributes/icon", { method: "POST", body: fd });
                              const data = await res.json().catch(() => ({}));
                              if (!res.ok) throw new Error(data?.error || "Error subiendo icono");
                              currentVal.color = data.iconUrl;
                              setMsg("Icono actualizado ✓");
                              router.refresh();
                            } catch (err) {
                              setMsg(`⚠️ ${(err as Error).message}`);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {groups.some((g) => !shownGroups.includes(g)) && (
            <select
              value=""
              onChange={(e) => e.target.value && setExtraGroups((x) => [...x, Number(e.target.value)])}
              className={input}
            >
              <option value="">+ Añadir otro atributo…</option>
              {groups
                .filter((g) => !shownGroups.includes(g))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Suplemento PVP (€)</span>
              <input type="number" step="0.01" value={edit.priceImpactIncl} onChange={(e) => setEdit({ ...edit, priceImpactIncl: Number(e.target.value) })} className={`w-full ${input}`} />
              <span className="text-[10px] text-slate-400">PVP final: {(basePriceIncl + (Number(edit.priceImpactIncl) || 0)).toFixed(2)} €</span>
            </label>
            <label>
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Stock</span>
              <input type="number" step="1" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: Number(e.target.value) })} className={`w-full ${input}`} />
            </label>
            <label>
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Referencia</span>
              <input value={edit.sku} onChange={(e) => setEdit({ ...edit, sku: e.target.value })} className={`w-full ${input}`} />
            </label>
            <label>
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">EAN13</span>
              <input value={edit.ean13} maxLength={13} onChange={(e) => setEdit({ ...edit, ean13: e.target.value })} className={`w-full ${input}`} />
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-500">
                Imagen de la combinación / atributo (opcional)
              </span>
              <label className="text-[11px] font-bold text-purple-700 hover:underline cursor-pointer">
                + Subir nueva foto
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setBusy(true);
                    try {
                      const fd = new FormData();
                      fd.append("csrfToken", csrfToken);
                      fd.append("productId", String(productId));
                      fd.append("file", file);
                      const res = await fetch("/api/admin/products/images", {
                        method: "POST",
                        body: fd,
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok) throw new Error(data?.error || "Error subiendo imagen");
                      setGallery((prev) => [...prev, data.image]);
                      setEdit((prev) => (prev ? { ...prev, imageId: data.image.id } : prev));
                    } catch (err) {
                      setMsg(`⚠️ ${(err as Error).message}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
            </div>
            {gallery.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEdit({ ...edit, imageId: null })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                    !edit.imageId
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Sin foto específica
                </button>
                {gallery.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setEdit({ ...edit, imageId: img.id })}
                    className={`w-11 h-11 rounded-lg border p-0.5 bg-white transition ${
                      edit.imageId === img.id
                        ? "border-purple-600 ring-2 ring-purple-300"
                        : "border-slate-200 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img src={img.url} alt="" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <label className="flex items-center gap-1.5 text-slate-700">
            <input type="checkbox" checked={edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} />
            Combinación por defecto (la que se muestra al abrir el producto)
          </label>
          <div className="flex gap-2">
            <button onClick={save} disabled={busy} className="bg-slate-900 text-white font-bold px-4 py-1.5 rounded-lg disabled:opacity-50">
              Guardar combinación
            </button>
            <button onClick={() => setEdit(null)} className="border border-slate-300 font-bold px-4 py-1.5 rounded-lg">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {msg && <p className="text-xs font-semibold text-slate-600">{msg}</p>}
    </section>
  );
}
