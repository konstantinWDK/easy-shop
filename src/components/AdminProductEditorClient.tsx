"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PRICE_MARKUP, PRICE_MARKUP_PCT, pvpFromCost } from "@/lib/pricing";
import { adminUrl, getProductUrl } from "@/lib/urls";
import { AdminRichTextEditor } from "@/components/AdminRichTextEditor";
import { AdminDeleteProductButton } from "@/components/AdminDeleteProductButton";
import { Upload, Star, Trash2, ImagePlus } from "lucide-react";

interface ProductEditorProps {
  csrfToken: string;
  product: {
    id?: number;
    legacyId?: number | null;
    name: string;
    slug: string;
    sku: string;
    ean13: string;
    price: number;
    wholesalePrice: number;
    taxRate: number;
    stock: number;
    minimalQuantity: number;
    weight: number;
    active: boolean;
    onSale: boolean;
    shortDescription: string;
    description: string;
    metaTitle: string;
    metaDescription: string;
    defaultCategoryId: number | null;
    brandId: number | null;
    assignedCharacters: string[];
    images: Array<{ id: number; url: string; isCover: boolean }>;
    variants: Array<{
      id: number;
      sku: string | null;
      priceImpact: number;
      stock: number;
      label: string;
    }>;
  };
  categories: Array<{ id: number; name: string }>;
  brands: Array<{ id: number; name: string }>;
  allCharacters: string[];
}

export function AdminProductEditorClient({
  csrfToken,
  product,
  categories,
  brands,
  allCharacters,
}: ProductEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(product.name);
  const [slug, setSlug] = useState(product.slug);
  const [sku, setSku] = useState(product.sku);
  const [ean13, setEan13] = useState(product.ean13);
  const [taxRate, setTaxRate] = useState(product.taxRate || 21);
  const [priceExcl, setPriceExcl] = useState(Number(product.price.toFixed(4)));
  const [priceIncl, setPriceIncl] = useState(
    Number((product.price * (1 + (product.taxRate || 21) / 100)).toFixed(2))
  );
  const [wholesalePrice, setWholesalePrice] = useState(
    Number((product.wholesalePrice || 0).toFixed(2))
  );
  // Producto nuevo: el PVP se calcula solo a partir del coste (coste + 150 %) hasta que lo cambies a mano.
  // Producto existente: no se recalcula nada solo (botón «↻ Coste +150 %»).
  const [priceAuto, setPriceAuto] = useState(!product.id);
  const [stock, setStock] = useState(product.stock);
  const [minimalQuantity, setMinimalQuantity] = useState(product.minimalQuantity || 1);
  const [weight, setWeight] = useState(Number((product.weight || 0).toFixed(2)));
  const [active, setActive] = useState(product.active);
  const [onSale, setOnSale] = useState(product.onSale);
  const [defaultCategoryId, setDefaultCategoryId] = useState<number>(
    product.defaultCategoryId || (categories[0]?.id ?? 10)
  );
  const [brandId, setBrandId] = useState<number | null>(product.brandId);
  const [shortDescription, setShortDescription] = useState(product.shortDescription);
  const [description, setDescription] = useState(product.description);
  const [metaTitle, setMetaTitle] = useState(product.metaTitle);
  const [metaDescription, setMetaDescription] = useState(product.metaDescription);

  const [characters, setCharacters] = useState<string[]>(product.assignedCharacters);
  const [selectedCharToAdd, setSelectedCharToAdd] = useState("");
  const [customCharToAdd, setCustomCharToAdd] = useState("");

  const [saving, setSaving] = useState(false);
  const [images, setImages] = useState(product.images);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageBusy, setImageBusy] = useState(false);
  const [imageMsg, setImageMsg] = useState("");
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const applyCostMarkup = (cost: number) => {
    if (!(cost > 0)) return;
    const pvp = pvpFromCost(cost);
    setPriceIncl(pvp);
    setPriceExcl(Number((pvp / (1 + taxRate / 100)).toFixed(4)));
  };

  const handleWholesaleChange = (val: number) => {
    setWholesalePrice(val);
    if (priceAuto) applyCostMarkup(val);
  };

  const handlePriceExclChange = (val: number) => {
    setPriceAuto(false);
    setPriceExcl(val);
    setPriceIncl(Number((val * (1 + taxRate / 100)).toFixed(2)));
  };

  const handlePriceInclChange = (val: number) => {
    setPriceAuto(false);
    setPriceIncl(val);
    setPriceExcl(Number((val / (1 + taxRate / 100)).toFixed(4)));
  };

  const applyQuickDiscount = (percent: number) => {
    const discountedIncl = Number((priceIncl * (1 - percent / 100)).toFixed(2));
    handlePriceInclChange(discountedIncl);
    setOnSale(true);
  };

  const addCharacter = (charName: string) => {
    const clean = charName.trim();
    if (!clean) return;
    if (!characters.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCharacters((prev) => [...prev, clean]);
    }
  };

  const removeCharacter = (charName: string) => {
    setCharacters((prev) => prev.filter((c) => c !== charName));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          id: product.id,
          name,
          slug,
          sku,
          ean13,
          price: Number(priceExcl),
          wholesalePrice: Number(wholesalePrice),
          taxRate: Number(taxRate),
          stock: Number(stock),
          minimalQuantity: Number(minimalQuantity),
          weight: Number(weight),
          active,
          onSale,
          defaultCategoryId: Number(defaultCategoryId) || undefined,
          brandId: brandId ? Number(brandId) : null,
          shortDescription,
          description,
          metaTitle,
          metaDescription,
          characterNames: characters,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: "err",
          text: data.error || "No se pudo guardar el producto.",
        });
      } else {
        setStatusMessage({
          type: "ok",
          text: "✓ Producto, precios y personajes guardados correctamente en PostgreSQL.",
        });
        router.refresh();
        if (!product.id && data.productId) {
          router.push(adminUrl(`/products/${data.productId}`));
        }
      }
    } catch {
      setStatusMessage({ type: "err", text: "Error de red al guardar el producto." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-6xl">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-20 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link href={adminUrl("/products")} className="hover:text-brand-600 font-bold">
              ← Volver a Productos
            </Link>
            {product.id && (
              <>
                <span>·</span>
                <span>
                  ID #{product.id} {product.legacyId ? `(PrestaShop ID: ${product.legacyId})` : ""}
                </span>
              </>
            )}
          </div>
          <h2 className="text-lg font-black text-slate-900 mt-1">
            {product.id ? `Editar: ${name}` : "Crear Nuevo Producto"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {product.id && (
            <AdminDeleteProductButton
              csrfToken={csrfToken}
              productId={product.id}
              productName={name}
              redirectAfter
            />
          )}
          {product.slug && (
            <Link
              href={getProductUrl({ slug })}
              target="_blank"
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              👁️ Ver en Tienda →
            </Link>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-extrabold shadow-lg transition"
          >
            {saving ? "Guardando..." : "💾 Guardar Cambios"}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold ${
            statusMessage.type === "ok"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-red-50 border-red-300 text-red-800"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Datos Principales */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
              1. Información General y Categoría
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Nombre del Producto *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Categoría Principal
                </label>
                <select
                  value={defaultCategoryId}
                  onChange={(e) => setDefaultCategoryId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs bg-white font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.id} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Marca / Fabricante
                </label>
                <select
                  value={brandId || ""}
                  onChange={(e) =>
                    setBrandId(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs bg-white"
                >
                  <option value="">Sin marca específica</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Referencia (SKU)
                </label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Código EAN13
                </label>
                <input
                  type="text"
                  maxLength={13}
                  value={ean13}
                  onChange={(e) => setEan13(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  URL Limpia SEO (Slug)
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono"
                />
              </div>
            </div>
          </section>

          {/* 2. Precios, Impuestos y Descuentos */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                2. Precios, IVA (21%) y Reglas de Oferta
              </h3>
              <span className="text-[11px] font-bold text-brand-600">
                Cálculo bidireccional automático Base ↔ PVP con IVA
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Precio Base (Sin IVA) €
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min={0}
                  value={priceExcl}
                  onChange={(e) => handlePriceExclChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-brand-700">
                  PVP Final (Con IVA) €{priceAuto && <span className="ml-1 font-semibold text-emerald-600">· auto coste +{PRICE_MARKUP_PCT} %</span>}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={priceIncl}
                  onChange={(e) => handlePriceInclChange(Number(e.target.value))}
                  className="w-full rounded-xl border-2 border-brand-500 bg-orange-50/30 px-3.5 py-2.5 text-sm font-black text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Coste Mayorista €
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={wholesalePrice}
                  onChange={(e) => handleWholesaleChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                {wholesalePrice > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPriceAuto(true);
                      applyCostMarkup(wholesalePrice);
                    }}
                    className="text-[11px] font-bold text-brand-700 hover:underline"
                    title={`Poner PVP = coste × ${PRICE_MARKUP} (${pvpFromCost(wholesalePrice).toFixed(2)} €)`}
                  >
                    ↻ Coste +{PRICE_MARKUP_PCT} % → {pvpFromCost(wholesalePrice).toFixed(2).replace(".", ",")} €
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  IVA Aplicado (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={taxRate}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setTaxRate(r);
                    setPriceIncl(Number((priceExcl * (1 + r / 100)).toFixed(2)));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-700">
                  ⚡ Aplicar descuento directo sobre el PVP actual:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 20, 25, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyQuickDiscount(pct)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-red-500 hover:bg-red-50 text-xs font-extrabold text-red-600 transition"
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-red-700 bg-red-50 border border-red-200 px-3.5 py-2 rounded-xl">
                <input
                  type="checkbox"
                  checked={onSale}
                  onChange={(e) => setOnSale(e.target.checked)}
                  className="h-4 w-4 rounded accent-red-600"
                />
                Mostrar cartel «¡Oferta!» en tienda
              </label>
            </div>
          </section>

          {/* 3. Asignación de Personajes (Filtro de Personajes de Figuras de Acción) */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                3. 🎭 Filtro de Personajes Asignados (Atributo «Personaje»)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Los personajes aquí asignados permiten filtrar este producto en «Figuras de Acción»
                y en su categoría.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {characters.length === 0 ? (
                <span className="text-xs text-slate-400 italic">
                  Ningún personaje asignado todavía. Añade uno abajo.
                </span>
              ) : (
                characters.map((ch) => (
                  <span
                    key={ch}
                    className="inline-flex items-center gap-2 bg-purple-100 text-purple-900 border border-purple-300 px-3 py-1.5 rounded-xl text-xs font-extrabold"
                  >
                    🎭 {ch}
                    <button
                      type="button"
                      onClick={() => removeCharacter(ch)}
                      className="text-purple-600 hover:text-red-600 font-black"
                    >
                      ✕
                    </button>
                  </span>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="flex gap-2">
                <select
                  value={selectedCharToAdd}
                  onChange={(e) => setSelectedCharToAdd(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  <option value="">Seleccionar de los {allCharacters.length} personajes...</option>
                  {allCharacters.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedCharToAdd) {
                      addCharacter(selectedCharToAdd);
                      setSelectedCharToAdd("");
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
                >
                  + Añadir
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customCharToAdd}
                  onChange={(e) => setCustomCharToAdd(e.target.value)}
                  placeholder="O escribe un nuevo personaje..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customCharToAdd.trim()) {
                      addCharacter(customCharToAdd.trim());
                      setCustomCharToAdd("");
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold shrink-0"
                >
                  + Crear Personaje
                </button>
              </div>
            </div>
          </section>

          {/* 4. Descripciones y SEO */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
              4. Descripciones y Metaetiquetas SEO
            </h3>

            <AdminRichTextEditor
              label="Descripción Corta (Resumen)"
              value={shortDescription}
              onChange={setShortDescription}
              minHeightClass="min-h-[110px]"
              placeholder="Resumen atractivo que aparece junto al precio..."
            />

            <AdminRichTextEditor
              label="Descripción Completa del Producto"
              value={description}
              onChange={setDescription}
              minHeightClass="min-h-[220px]"
              placeholder="Detalles, dimensiones, materiales, instrucciones..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Meta Title (SEO Google)
                </label>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Meta Description (SEO Google)
                </label>
                <input
                  type="text"
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Stock, Estado, Fotos & Variantes */}
        <div className="space-y-6">
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
              Inventario y Visibilidad
            </h3>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <span className="text-xs font-extrabold text-slate-800">
                Producto Visible (Activo)
              </span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
            </label>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Stock Disponible (Unidades)
              </label>
              <input
                type="number"
                value={stock}
                onChange={(e) => setStock(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-black"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Cant. Mínima
                </label>
                <input
                  type="number"
                  min={1}
                  value={minimalQuantity}
                  onChange={(e) => setMinimalQuantity(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Peso (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </section>

          {/* Galería de Fotos */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-900">
                <ImagePlus className="w-4 h-4 text-purple-600" />
                <span>Fotos del Producto ({images.length})</span>
              </h3>
            </div>

            {product.id ? (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-purple-500 bg-slate-50/70 hover:bg-purple-50/40 p-4 text-center cursor-pointer transition">
                  <Upload className="w-5 h-5 text-purple-600" />
                  <span className="text-xs font-bold text-slate-700">
                    {imageBusy ? "Subiendo..." : "Subir nuevas imágenes (JPG, PNG, WebP)"}
                  </span>
                  <span className="text-[10px] text-slate-400">Puedes seleccionar varias a la vez</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={imageBusy}
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (!files.length || !product.id) return;
                      setImageBusy(true);
                      setImageMsg("");
                      try {
                        for (const file of files) {
                          const fd = new FormData();
                          fd.append("csrfToken", csrfToken);
                          fd.append("productId", String(product.id));
                          fd.append("file", file);
                          const res = await fetch("/api/admin/products/images", {
                            method: "POST",
                            body: fd,
                          });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok) throw new Error(data?.error || "Error subiendo imagen");
                          setImages((prev) => [...prev, data.image]);
                        }
                        setImageMsg("Imagen(es) subida(s) correctamente.");
                        router.refresh();
                      } catch (err) {
                        setImageMsg((err as Error).message);
                      } finally {
                        setImageBusy(false);
                      }
                    }}
                  />
                </label>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="O pegar URL de imagen..."
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={imageBusy || !imageUrlInput.trim()}
                    onClick={async () => {
                      if (!product.id || !imageUrlInput.trim()) return;
                      setImageBusy(true);
                      setImageMsg("");
                      try {
                        const res = await fetch("/api/admin/products/images", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "add_url",
                            csrfToken,
                            productId: product.id,
                            url: imageUrlInput.trim(),
                          }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(data?.error || "Error");
                        setImages((prev) => [...prev, data.image]);
                        setImageUrlInput("");
                        setImageMsg("URL añadida.");
                        router.refresh();
                      } catch (err) {
                        setImageMsg((err as Error).message);
                      } finally {
                        setImageBusy(false);
                      }
                    }}
                    className="rounded-xl bg-slate-900 hover:bg-purple-700 text-white text-xs font-bold px-3 py-2 disabled:opacity-50 transition shrink-0"
                  >
                    Añadir URL
                  </button>
                </div>
                {imageMsg && <p className="text-[11px] font-semibold text-purple-700">{imageMsg}</p>}
              </div>
            ) : (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                Guarda primero el producto para poder subir o añadir imágenes.
              </p>
            )}

            {images.length === 0 ? (
              <p className="text-xs text-slate-400">Sin fotos asociadas.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className={`group relative aspect-square rounded-xl border p-1.5 bg-white flex items-center justify-center ${
                      img.isCover ? "border-brand-500 ring-2 ring-brand-200" : "border-slate-200"
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={name}
                      className="max-h-full max-w-full object-contain"
                    />
                    {img.isCover && (
                      <span className="absolute bottom-1 inset-x-1 text-center bg-brand-600 text-white text-[9px] font-bold rounded py-0.5">
                        Portada
                      </span>
                    )}
                    {product.id && (
                      <div className="absolute top-1 right-1 flex gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition">
                        {!img.isCover && (
                          <button
                            type="button"
                            disabled={imageBusy}
                            title="Marcar como portada"
                            onClick={async () => {
                              setImageBusy(true);
                              try {
                                const res = await fetch("/api/admin/products/images", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "set_cover",
                                    csrfToken,
                                    productId: product.id,
                                    imageId: img.id,
                                  }),
                                });
                                if (res.ok) {
                                  setImages((prev) =>
                                    prev.map((x) => ({ ...x, isCover: x.id === img.id }))
                                  );
                                  router.refresh();
                                }
                              } finally {
                                setImageBusy(false);
                              }
                            }}
                            className="w-6 h-6 rounded-md bg-white/95 hover:bg-amber-500 hover:text-white text-slate-700 border border-slate-200 shadow flex items-center justify-center"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={imageBusy}
                          title="Eliminar foto"
                          onClick={async () => {
                            if (!window.confirm("¿Eliminar esta imagen del producto?")) return;
                            setImageBusy(true);
                            try {
                              const res = await fetch("/api/admin/products/images", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "delete",
                                  csrfToken,
                                  productId: product.id,
                                  imageId: img.id,
                                }),
                              });
                              if (res.ok) {
                                setImages((prev) => {
                                  const next = prev.filter((x) => x.id !== img.id);
                                  if (img.isCover && next.length > 0 && !next.some((x) => x.isCover)) {
                                    next[0] = { ...next[0], isCover: true };
                                  }
                                  return next;
                                });
                                router.refresh();
                              }
                            } finally {
                              setImageBusy(false);
                            }
                          }}
                          className="w-6 h-6 rounded-md bg-white/95 hover:bg-red-600 hover:text-white text-red-600 border border-slate-200 shadow flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Las combinaciones se editan en el bloque "Combinaciones y atributos" de debajo. */}
          {product.variants.length > 0 && (
            <p className="text-[11px] text-slate-500 bg-white p-4 rounded-2xl border border-slate-200">
              🎨 {product.variants.length} combinaciones · edítalas más abajo, en <strong>Combinaciones y atributos</strong>. El stock
              del producto es la suma de sus combinaciones.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

