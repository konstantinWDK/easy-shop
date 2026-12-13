"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PriceTag } from "./PriceTag";
import { trackViewItemList } from "@/lib/analytics";
import { ProductCardGallery } from "./ProductCardGallery";
import pokemonIcons from "@/lib/pokemon-icons.json";
import {
  Users,
  X,
  SlidersHorizontal,
  FolderTree,
  Euro,
  Check,
  Sparkles,
  ListChecks,
  Calendar,
} from "lucide-react";

export interface CategoryProductItem {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  priceIncl: number;
  /** PVP antes de la rebaja (null si no hay) */
  regularIncl: number | null;
  onSale: boolean;
  inStock: boolean;
  createdAt: string;
  coverUrl: string;
  imageUrls?: string[];
  subcategoryName?: string | null;
  subcategorySlug?: string | null;
  characters: string[];
  attributesByGroup: Record<string, string[]>;
  featuresByName: Record<string, string[]>;
}

export interface SubcategoryLinkItem {
  id: number;
  name: string;
  slug: string;
  url: string;
}

interface CategoryCatalogClientProps {
  categoryName: string;
  subcategories: SubcategoryLinkItem[];
  products: CategoryProductItem[];
  initialCharacter?: string;
  characterIcons?: Record<string, string>;
}

type SortOption = "relevance" | "newest" | "oldest" | "price-asc" | "price-desc" | "name-asc";
type PriceRangeOption = "all" | "under-15" | "15-30" | "over-30";
type DateRangeOption = "all" | "7d" | "30d" | "90d";

export function CategoryCatalogClient({
  categoryName,
  subcategories,
  products,
  initialCharacter = "",
  characterIcons = {},
}: CategoryCatalogClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCharacter, setSelectedCharacter] = useState(initialCharacter);

  useEffect(() => {
    if (products.length === 0) return;
    trackViewItemList(
      categoryName,
      products.slice(0, 24).map((p, idx) => ({
        item_id: p.sku || String(p.id),
        item_name: p.name,
        ...(p.subcategoryName ? { item_category: p.subcategoryName } : { item_category: categoryName }),
        price: p.priceIncl,
        quantity: 1,
        index: idx,
      }))
    );
  }, [categoryName, products]);
  const [characterSearch, setCharacterSearch] = useState("");
  const [expandTopCharacters, setExpandTopCharacters] = useState(false);
  const [priceRange, setPriceRange] = useState<PriceRangeOption>("all");
  const [dateRange, setDateRange] = useState<DateRangeOption>("all");
  const [onlyOnSale, setOnlyOnSale] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("relevance");
  const [selectedAttributes, setSelectedAttributes] = useState<
    Record<string, string>
  >({});
  const [selectedFeatures, setSelectedFeatures] = useState<
    Record<string, string>
  >({});
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const catLower = categoryName.toLowerCase();
  const isPokemonCat = /pok[eé]mon/i.test(catLower);
  const isDinoCat = /dinosaur/i.test(catLower);
  const charSingular = isPokemonCat ? "Pokémon" : isDinoCat ? "Dinosaurio" : "Personaje";
  const charPlural = isPokemonCat ? "Pokémon" : isDinoCat ? "Dinosaurios" : "Personajes";
  const charPlaceholder = isPokemonCat
    ? "Buscar Pokémon (ej. Pikachu, Charizard, Eevee...)"
    : isDinoCat
    ? "Buscar dinosaurio (ej. T-Rex, Velociraptor...)"
    : "Buscar personaje (ej. Goku, Spiderman, Luffy...)";

  // Extract all characters with counts across all products in this category
  const allCharacters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      for (const ch of p.characters) {
        counts.set(ch, (counts.get(ch) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
  }, [products]);

  // Extract dynamic Attribute Groups (Caja, Centímetros, Color, etc.) excluding Personaje (already shown separately)
  const attributeFacets = useMemo(() => {
    const groupMap = new Map<string, Map<string, number>>();
    for (const p of products) {
      for (const [groupName, vals] of Object.entries(p.attributesByGroup)) {
        const gLower = groupName.toLowerCase();
        if (gLower.includes("personaje") || gLower.includes("pokemon") || gLower.includes("dinosaurio")) continue;
        if (!groupMap.has(groupName)) {
          groupMap.set(groupName, new Map());
        }
        const valMap = groupMap.get(groupName)!;
        for (const v of vals) {
          valMap.set(v, (valMap.get(v) || 0) + 1);
        }
      }
    }

    return Array.from(groupMap.entries())
      .map(([groupName, valMap]) => ({
        groupName,
        options: Array.from(valMap.entries())
          .map(([value, count]) => ({ value, count }))
          .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "es")),
      }))
      .filter((g) => g.options.length > 0);
  }, [products]);

  // Extract dynamic Feature Facets (Material, Escala, Franja de edad, Tema, etc.)
  const featureFacets = useMemo(() => {
    const allowedFeatures = new Set([
      "Material",
      "Escala",
      "Franja de edad",
      "Rango de edad",
      "Tema",
      "Tipo de artículo",
      "Condición",
      "Género",
      "Control remoto",
    ]);
    const featMap = new Map<string, Map<string, number>>();
    for (const p of products) {
      for (const [fName, vals] of Object.entries(p.featuresByName)) {
        if (!allowedFeatures.has(fName)) continue;
        if (!featMap.has(fName)) {
          featMap.set(fName, new Map());
        }
        const valMap = featMap.get(fName)!;
        for (const v of vals) {
          valMap.set(v, (valMap.get(v) || 0) + 1);
        }
      }
    }

    return Array.from(featMap.entries())
      .map(([featureName, valMap]) => ({
        featureName,
        options: Array.from(valMap.entries())
          .map(([value, count]) => ({ value, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 12),
      }))
      .filter((f) => f.options.length > 1);
  }, [products]);

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const charTarget = selectedCharacter.trim().toLowerCase();

    const list = products.filter((p) => {
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchSku = (p.sku || "").toLowerCase().includes(q);
        const matchChar = p.characters.some((c) =>
          c.toLowerCase().includes(q)
        );
        if (!matchName && !matchSku && !matchChar) return false;
      }

      if (charTarget) {
        const hasChar = p.characters.some(
          (c) => c.toLowerCase() === charTarget
        );
        if (!hasChar) return false;
      }

      if (priceRange === "under-15" && p.priceIncl > 15) return false;
      if (
        priceRange === "15-30" &&
        (p.priceIncl < 15 || p.priceIncl > 30)
      )
        return false;
      if (priceRange === "over-30" && p.priceIncl <= 30) return false;
      if (onlyOnSale && !p.onSale) return false;
      if (onlyInStock && !p.inStock) return false;
      if (dateRange !== "all") {
        const days = dateRange === "7d" ? 7 : dateRange === "30d" ? 30 : 90;
        const cutoff = Date.now() - days * 86_400_000;
        if (new Date(p.createdAt).getTime() < cutoff) return false;
      }

      for (const [groupName, selectedVal] of Object.entries(
        selectedAttributes
      )) {
        if (!selectedVal) continue;
        const prodVals = p.attributesByGroup[groupName] || [];
        if (!prodVals.includes(selectedVal)) return false;
      }

      for (const [featName, selectedVal] of Object.entries(selectedFeatures)) {
        if (!selectedVal) continue;
        const prodVals = p.featuresByName[featName] || [];
        if (!prodVals.includes(selectedVal)) return false;
      }

      return true;
    });

    if (sortBy === "newest") {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id
      );
    }
    if (sortBy === "oldest") {
      return [...list].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id
      );
    }
    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.priceIncl - b.priceIncl);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.priceIncl - a.priceIncl);
    }
    if (sortBy === "name-asc") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
    }
    return list;
  }, [
    products,
    searchQuery,
    selectedCharacter,
    priceRange,
    dateRange,
    onlyOnSale,
    onlyInStock,
    selectedAttributes,
    selectedFeatures,
    sortBy,
  ]);

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedCharacter ? 1 : 0) +
    (priceRange !== "all" ? 1 : 0) +
    (dateRange !== "all" ? 1 : 0) +
    (onlyOnSale ? 1 : 0) +
    (onlyInStock ? 1 : 0) +
    Object.values(selectedAttributes).filter(Boolean).length +
    Object.values(selectedFeatures).filter(Boolean).length;

  function resetAllFilters() {
    setSearchQuery("");
    setSelectedCharacter("");
    setPriceRange("all");
    setDateRange("all");
    setOnlyOnSale(false);
    setOnlyInStock(false);
    setSelectedAttributes({});
    setSelectedFeatures({});
    setSortBy("relevance");
  }

  function toggleAttribute(groupName: string, value: string) {
    setSelectedAttributes((prev) => ({
      ...prev,
      [groupName]: prev[groupName] === value ? "" : value,
    }));
  }

  function toggleFeature(featName: string, value: string) {
    setSelectedFeatures((prev) => ({
      ...prev,
      [featName]: prev[featName] === value ? "" : value,
    }));
  }

  const visibleTopCharacters = useMemo(() => {
    const list = characterSearch.trim()
      ? allCharacters.filter((c) =>
          c.name.toLowerCase().includes(characterSearch.trim().toLowerCase())
        )
      : allCharacters;
    return expandTopCharacters || characterSearch.trim()
      ? list
      : list.slice(0, 22);
  }, [allCharacters, characterSearch, expandTopCharacters]);

  return (
    <div className="space-y-6">
      {/* 1. BARRA SUPERIOR RÁPIDA DE PERSONAJES (Si la categoría tiene personajes asignados) */}
      {allCharacters.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block bg-purple-700 text-white text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Filtro por {charPlural} ({allCharacters.length})
                </span>
                {selectedCharacter && (
                  <span className="text-xs font-extrabold text-purple-700">
                    Activo: {selectedCharacter}
                  </span>
                )}
              </div>
              <h2 className="inline-flex items-center gap-2 text-base sm:text-lg font-black text-slate-900 mt-1">
                <Users className="w-5 h-5 text-purple-600" />
                <span>¡Filtra tus juguetes por {charSingular}!</span>
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={characterSearch}
                onChange={(e) => setCharacterSearch(e.target.value)}
                placeholder={charPlaceholder}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-full sm:w-64 focus:outline-none focus:border-purple-600"
              />
              {selectedCharacter && (
                <button
                  type="button"
                  onClick={() => setSelectedCharacter("")}
                  className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-50 text-red-700 hover:bg-red-100 text-xs font-extrabold transition"
                >
                  <span>Quitar</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCharacter("")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                !selectedCharacter
                  ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-purple-400"
              }`}
            >
              Todos ({products.length})
            </button>

            {visibleTopCharacters.map((char) => {
              const isSelected =
                selectedCharacter.toLowerCase() === char.name.toLowerCase();
              const iconUrl =
                characterIcons[char.name.toLowerCase()] ||
                (pokemonIcons as Record<string, string>)[char.name.toLowerCase()];
              return (
                <button
                  key={char.name}
                  type="button"
                  onClick={() =>
                    setSelectedCharacter(isSelected ? "" : char.name)
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-purple-700 text-white border-purple-700 shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:border-purple-500 hover:text-purple-700"
                  }`}
                >
                  {iconUrl && (
                    <img
                      src={iconUrl}
                      alt=""
                      width={36}
                      height={36}
                      loading="lazy"
                      className="w-9 h-9 object-contain shrink-0 -my-1"
                    />
                  )}
                  <span>{char.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isSelected
                        ? "bg-white/25 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {char.count}
                  </span>
                </button>
              );
            })}
          </div>

          {!characterSearch.trim() && allCharacters.length > 22 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setExpandTopCharacters((prev) => !prev)}
                className="text-xs font-extrabold text-purple-700 hover:underline"
              >
                {expandTopCharacters
                  ? `▲ Mostrar menos ${charPlural.toLowerCase()}`
                  : `▼ Ver los ${allCharacters.length} ${charPlural.toLowerCase()} de esta categoría`}
              </button>
            </div>
          )}
        </section>
      )}

      {/* 2. BARRA DE CONTROL SUPERIOR (Búsqueda interna, Ordenación y Botón Filtros Móvil) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[220px]">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="lg:hidden inline-flex items-center gap-1.5 bg-purple-700 text-white text-xs font-extrabold px-3.5 py-2.5 rounded-xl"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtros</span>
            </span>
            {activeFiltersCount > 0 && (
              <span className="bg-amber-400 text-slate-900 px-1.5 py-0.2 rounded-full text-[10px]">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Buscar dentro de ${categoryName}...`}
            className="w-full max-w-md rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:outline-none focus:border-purple-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-red-600 hover:underline"
            >
              <span>Limpiar filtros ({activeFiltersCount})</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-purple-600"
          >
            <option value="relevance">Ordenar por: Relevancia</option>
            <option value="newest">Novedades: más recientes primero</option>
            <option value="oldest">Más antiguos primero</option>
            <option value="price-asc">Precio: más baratos primero</option>
            <option value="price-desc">Precio: más caros primero</option>
            <option value="name-asc">Nombre: A - Z</option>
          </select>
        </div>
      </div>

      {/* 3. LAYOUT DE 2 COLUMNAS: SIDEBAR DE FILTROS + CATÁLOGO DE PRODUCTOS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* SIDEBAR DE FILTROS DE CATEGORÍA */}
        <aside
          className={`lg:col-span-3 bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-6 ${
            mobileFiltersOpen ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-black uppercase tracking-wider text-slate-900">
              <SlidersHorizontal className="w-4 h-4 text-purple-600" />
              <span>Filtrar Productos</span>
            </h3>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[11px] font-extrabold text-red-600 hover:underline"
              >
                Resetear
              </button>
            )}
          </div>

          {/* Subcategorías */}
          {subcategories.length > 0 && (
            <div className="space-y-2.5 border-b border-slate-100 pb-5">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
                <FolderTree className="w-3.5 h-3.5" />
                <span>Subcategorías ({subcategories.length})</span>
              </h4>
              <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1 text-xs">
                {subcategories.map((sub) => (
                  <li key={sub.id}>
                    <Link
                      href={sub.url}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-purple-50 text-slate-700 hover:text-purple-700 font-semibold transition"
                    >
                      <span className="truncate">{sub.name}</span>
                      <span className="text-[10px] text-slate-400">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Filtro por Rango de Precio */}
          <div className="space-y-2.5 border-b border-slate-100 pb-5">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
              <Euro className="w-3.5 h-3.5" />
              <span>Precio (IVA incl.)</span>
            </h4>
            <div className="space-y-1.5 text-xs">
              {[
                { key: "all", label: "Todos los precios" },
                { key: "under-15", label: "Hasta 15 €" },
                { key: "15-30", label: "De 15 € a 30 €" },
                { key: "over-30", label: "Más de 30 €" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPriceRange(opt.key as PriceRangeOption)}
                  className={`w-full text-left px-3 py-2 rounded-xl font-bold transition flex items-center justify-between ${
                    priceRange === opt.key
                      ? "bg-purple-700 text-white shadow-sm"
                      : "bg-slate-50 text-slate-700 hover:bg-purple-50 hover:text-purple-700"
                  }`}
                >
                  <span>{opt.label}</span>
                  {priceRange === opt.key && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {/* Filtro por Fecha de añadido y Disponibilidad */}
          <div className="space-y-3 border-b border-slate-100 pb-5">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
              <Calendar className="w-3.5 h-3.5" />
              <span>Fecha y disponibilidad</span>
            </h4>
            <div className="space-y-1.5 text-xs">
              {[
                { key: "all", label: "Todas las fechas" },
                { key: "7d", label: "Últimos 7 días" },
                { key: "30d", label: "Últimos 30 días" },
                { key: "90d", label: "Últimos 90 días" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDateRange(opt.key as DateRangeOption)}
                  className={`w-full text-left px-3 py-2 rounded-xl font-bold transition flex items-center justify-between ${
                    dateRange === opt.key
                      ? "bg-purple-700 text-white shadow-sm"
                      : "bg-slate-50 text-slate-700 hover:bg-purple-50 hover:text-purple-700"
                  }`}
                >
                  <span>{opt.label}</span>
                  {dateRange === opt.key && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
            <div className="pt-1 space-y-2 text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="rounded border-slate-300 text-purple-700 focus:ring-purple-600"
                />
                <span>Solo en stock</span>
              </label>
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOnSale}
                  onChange={(e) => setOnlyOnSale(e.target.checked)}
                  className="rounded border-slate-300 text-purple-700 focus:ring-purple-600"
                />
                <span>Solo en oferta</span>
              </label>
            </div>
          </div>

          {/* Filtro lateral de Personajes */}
          {allCharacters.length > 0 && (
            <div className="space-y-2.5 border-b border-slate-100 pb-5">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
                <Users className="w-3.5 h-3.5" />
                <span>{charSingular} ({allCharacters.length})</span>
              </h4>
              <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                {allCharacters.map((char) => {
                  const isSelected =
                    selectedCharacter.toLowerCase() ===
                    char.name.toLowerCase();
                  const iconUrl =
                characterIcons[char.name.toLowerCase()] ||
                (pokemonIcons as Record<string, string>)[char.name.toLowerCase()];
                  return (
                    <button
                      key={char.name}
                      type="button"
                      onClick={() =>
                        setSelectedCharacter(isSelected ? "" : char.name)
                      }
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition ${
                        isSelected
                          ? "bg-purple-700 text-white font-bold"
                          : "hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {iconUrl && (
                          <img
                            src={iconUrl}
                            alt=""
                            width={32}
                            height={32}
                            loading="lazy"
                            className="w-8 h-8 object-contain shrink-0"
                          />
                        )}
                        <span className="truncate">{char.name}</span>
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {char.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filtros Dinámicos por Atributos (Caja, Centímetros, Color, etc.) */}
          {attributeFacets.map((facet) => (
            <div
              key={facet.groupName}
              className="space-y-2.5 border-b border-slate-100 pb-5 last:border-b-0"
            >
              <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{facet.groupName}</span>
              </h4>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
                {facet.options.map((opt) => {
                  const isSelected =
                    selectedAttributes[facet.groupName] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        toggleAttribute(facet.groupName, opt.value)
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition flex items-center gap-1 ${
                        isSelected
                          ? "bg-purple-700 text-white border-purple-700"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:border-purple-400"
                      }`}
                    >
                      <span>{opt.value}</span>
                      <span className="opacity-70">({opt.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Filtros Dinámicos por Características Técnicas */}
          {featureFacets.map((facet) => (
            <div
              key={facet.featureName}
              className="space-y-2.5 border-b border-slate-100 pb-5 last:border-b-0"
            >
              <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-700">
                <ListChecks className="w-3.5 h-3.5" />
                <span>{facet.featureName}</span>
              </h4>
              <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                {facet.options.map((opt) => {
                  const isSelected =
                    selectedFeatures[facet.featureName] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        toggleFeature(facet.featureName, opt.value)
                      }
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition ${
                        isSelected
                          ? "bg-purple-700 text-white font-bold"
                          : "hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <span className="truncate">{opt.value}</span>
                      <span className="text-[10px] opacity-75">
                        ({opt.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* PARRILLA DE PRODUCTOS DE LA CATEGORÍA */}
        <div className="lg:col-span-9">
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <p className="text-base font-extrabold text-slate-900">
                No se encontraron productos con esos filtros
              </p>
              <p className="text-xs text-slate-500">
                Prueba a quitar alguno de los filtros activos para ver más juguetes de {categoryName}.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-block bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl transition"
              >
                Ver todos los productos ({products.length})
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6">
              {filteredProducts.map((product) => {
                return (
                <Link
                  key={product.id}
                  href={`/producto/${product.slug}`}
                  className="group bg-white rounded-2xl border border-slate-200 hover:border-brand-500 hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 overflow-hidden flex flex-col"
                >
                  <ProductCardGallery
                    images={product.imageUrls && product.imageUrls.length > 0 ? product.imageUrls : [product.coverUrl]}
                    alt={product.name}
                    badge={
                      product.onSale ? (
                        <span className="absolute top-3 left-3 z-20 text-[10px] font-extrabold uppercase bg-[#e0245e] text-white px-2.5 py-0.5 rounded-full shadow">
                          {product.regularIncl ? `-${Math.round((1 - product.priceIncl / product.regularIncl) * 100)}%` : "¡Oferta!"}
                        </span>
                      ) : undefined
                    }
                  />

                  <div className="p-3 sm:p-4 flex flex-col gap-1.5">
                    {product.subcategoryName && (
                      <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-brand-600 truncate">
                        {product.subcategoryName}
                      </span>
                    )}
                    {product.characters.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {product.characters.slice(0, 3).map((ch) => (
                          <span
                            key={ch}
                            className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md"
                          >
                            <Users className="w-2.5 h-2.5" />
                            <span>{ch}</span>
                          </span>
                        ))}
                        {product.characters.length > 3 && (
                          <span className="inline-block bg-slate-100 text-slate-600 text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                            +{product.characters.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-brand-600 leading-snug">
                      {product.name}
                    </h3>

                    <PriceTag className="pt-1" priceIncl={product.priceIncl} regularIncl={product.regularIncl} />
                  </div>
                </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

