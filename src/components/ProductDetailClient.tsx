"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { displayPrices, fmtEur, type SaleRule } from "@/lib/pricing";
import { PriceTag } from "./PriceTag";
import { useCart } from "./CartContext";
import { TransformerAddButton } from "./TransformerAddButton";
import { ProductCardGallery } from "./ProductCardGallery";
import { Search, Truck, X, Tag, Lock, ShieldCheck } from "lucide-react";
import { trackViewItem } from "@/lib/analytics";

export interface VariantAttributeItem {
  groupId: number;
  groupName: string;
  valueId: number;
  valueName: string;
  swatchUrl?: string | null;
  /** la miniatura es la foto de la combinación (se muestra más grande) */
  isPhoto?: boolean;
  colorHex?: string | null;
}

export interface VariantInfo {
  id: number;
  sku: string | null;
  ean13: string | null;
  priceImpact: number;
  stock: number;
  isDefault: boolean;
  label: string;
  imageUrl?: string | null;
  imageUrls?: string[];
  swatchUrl?: string | null;
  colorHex?: string | null;
  attributes?: VariantAttributeItem[];
}

export interface RibbonProductItem {
  id: number;
  name: string;
  href: string;
  priceIncl: string;
  regularIncl?: string;
  imageUrls: string[];
  categoryName?: string | null;
}

interface ProductDetailClientProps {
  product: {
    id: number;
    name: string;
    slug: string;
    sku: string | null;
    ean13: string | null;
    shortDescriptionParagraphs?: string[];
    basePriceExcl: number;
    taxRate?: number;
    /** rebaja activa (la misma que aplica el carrito) */
    sale?: SaleRule | null;
    stock: number;
    images: Array<{ id: number; url: string; legend: string | null; isCover: boolean }>;
    variants: VariantInfo[];
  };
  ribbonProducts?: RibbonProductItem[];
}

export function ProductDetailClient({ product, ribbonProducts = [] }: ProductDetailClientProps) {
  const { addItem } = useCart();

  // 1. Galería limpia con ÚNICAMENTE las fotos reales del producto
  const galleryImages = useMemo(() => {
    const list: Array<{ id: string; url: string; legend: string }> = [];
    const seen = new Set<string>();

    // Primero las fotos oficiales del producto
    for (const img of product.images) {
      if (img.url && !seen.has(img.url)) {
        seen.add(img.url);
        list.push({
          id: `img-${img.id}`,
          url: img.url,
          legend: img.legend || product.name,
        });
      }
    }

    // Luego cualquier foto adicional asignada a variantes (que sean fotos reales)
    for (const v of product.variants) {
      const candidateUrls = [...(v.imageUrls || []), ...(v.imageUrl ? [v.imageUrl] : [])];
      for (const u of candidateUrls) {
        if (u && !seen.has(u) && !u.includes("/attributes/")) {
          seen.add(u);
          list.push({
            id: `var-${v.id}-${u}`,
            url: u,
            legend: `${product.name} - ${v.label}`,
          });
        }
      }
    }

    if (list.length === 0) {
      list.push({
        id: "placeholder",
        url: "/legacy-media/products/placeholder.svg",
        legend: product.name,
      });
    }

    return list;
  }, [product.images, product.variants, product.name]);

  const defaultVariant =
    product.variants.find((v) => v.isDefault) || product.variants[0] || null;

  // Imagen inicial: portada del producto o foto de la variante por defecto
  const initialImage = useMemo(() => {
    if (defaultVariant?.imageUrl && !defaultVariant.imageUrl.includes("/attributes/")) {
      return defaultVariant.imageUrl;
    }
    const cover = product.images.find((i) => i.isCover);
    if (cover?.url) return cover.url;
    return galleryImages[0]?.url || "/legacy-media/products/placeholder.svg";
  }, [defaultVariant, product.images, galleryImages]);

  const [selectedVariantId, setSelectedVariantId] = useState<number | undefined>(
    defaultVariant?.id
  );
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>(initialImage);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchGalleryStartX = React.useRef<number | null>(null);
  const [qty, setQty] = useState(1);
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        raf = 0;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // Sincronizar imagen y variante inicial cuando cambie de producto
  useEffect(() => {
    setSelectedImageUrl(initialImage);
    setSelectedVariantId(defaultVariant?.id);
    const initialPrice = displayPrices(product.basePriceExcl, defaultVariant?.priceImpact || 0, product.taxRate ?? 21, product.sale).finalIncl;
    trackViewItem({
      item_id: defaultVariant?.sku || product.sku || String(product.id),
      item_name: product.name,
      ...(defaultVariant?.label ? { item_variant: defaultVariant.label } : {}),
      price: initialPrice,
      quantity: 1,
    });
  }, [product.id, initialImage, defaultVariant?.id]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) || null;
  const effectiveStock = activeVariant ? activeVariant.stock : product.stock;
  const isOutOfStock = effectiveStock <= 0;
  // Mismo cálculo que el carrito: PVP normal y, si hay rebaja, el rebajado
  const priceInfo = displayPrices(product.basePriceExcl, activeVariant?.priceImpact || 0, product.taxRate ?? 21, product.sale);
  const unitPriceIncl = priceInfo.finalIncl;

  // Índice actual de la foto activa dentro de la galería
  const currentImageIndex = useMemo(() => {
    const idx = galleryImages.findIndex((img) => img.url === selectedImageUrl);
    return idx >= 0 ? idx : 0;
  }, [galleryImages, selectedImageUrl]);

  // Navegar a la foto anterior
  function handlePrevImage(e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (galleryImages.length <= 1) return;
    const nextIdx = (currentImageIndex - 1 + galleryImages.length) % galleryImages.length;
    setSelectedImageUrl(galleryImages[nextIdx].url);
  }

  // Navegar a la foto siguiente
  function handleNextImage(e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (galleryImages.length <= 1) return;
    const nextIdx = (currentImageIndex + 1) % galleryImages.length;
    setSelectedImageUrl(galleryImages[nextIdx].url);
  }

  // Seleccionar miniatura
  function handleSelectThumbnail(url: string, e?: React.MouseEvent) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setSelectedImageUrl(url);

    // Si la foto seleccionada pertenece a una variante específica, la marcamos como activa
    const matchedVariant = product.variants.find(
      (v) => v.imageUrl === url || (v.imageUrls && v.imageUrls.includes(url))
    );
    if (matchedVariant) {
      setSelectedVariantId(matchedVariant.id);
    }
  }

  // Abrir Lightbox ampliado
  function handleOpenLightbox(e?: React.MouseEvent) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setLightboxOpen(true);
  }

  // Cerrar Lightbox
  function handleCloseLightbox() {
    setLightboxOpen(false);
  }

  // Bloquear el scroll de la página cuando el Lightbox esté abierto y soportar teclas izquierda/derecha/esc
  useEffect(() => {
    if (!lightboxOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft") {
        setSelectedImageUrl((prev) => {
          const idx = galleryImages.findIndex((img) => img.url === prev);
          const nextIdx =
            ((idx >= 0 ? idx : 0) - 1 + galleryImages.length) % galleryImages.length;
          return galleryImages[nextIdx].url;
        });
      } else if (e.key === "ArrowRight") {
        setSelectedImageUrl((prev) => {
          const idx = galleryImages.findIndex((img) => img.url === prev);
          const nextIdx = ((idx >= 0 ? idx : 0) + 1) % galleryImages.length;
          return galleryImages[nextIdx].url;
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, galleryImages]);

  // Agrupar atributos por grupo (Color, Caja, Tamaño, Personaje, etc.)
  const attributeGroups = useMemo(() => {
    const groupsMap = new Map<
      number,
      {
        groupId: number;
        groupName: string;
        options: Map<
          number,
          {
            valueId: number;
            valueName: string;
            swatchUrl?: string | null;
            isPhoto?: boolean;
            colorHex?: string | null;
          }
        >;
      }
    >();

    for (const v of product.variants) {
      for (const attr of v.attributes || []) {
        if (!groupsMap.has(attr.groupId)) {
          groupsMap.set(attr.groupId, {
            groupId: attr.groupId,
            groupName: attr.groupName,
            options: new Map(),
          });
        }
        const g = groupsMap.get(attr.groupId)!;
        if (!g.options.has(attr.valueId)) {
          g.options.set(attr.valueId, {
            valueId: attr.valueId,
            valueName: attr.valueName,
            swatchUrl: attr.swatchUrl || null,
            isPhoto: Boolean(attr.isPhoto),
            colorHex: attr.colorHex || null,
          });
        }
      }
    }

    return Array.from(groupsMap.values()).map((g) => ({
      groupId: g.groupId,
      groupName: g.groupName,
      options: Array.from(g.options.values()),
    }));
  }, [product.variants]);

  // Al seleccionar una variante directamente
  function handleSelectVariant(variant: VariantInfo) {
    setSelectedVariantId(variant.id);
    if (variant.imageUrl && !variant.imageUrl.includes("/attributes/")) {
      setSelectedImageUrl(variant.imageUrl);
      return;
    }
    if (variant.imageUrls && variant.imageUrls.length > 0) {
      const valid = variant.imageUrls.find((u) => !u.includes("/attributes/"));
      if (valid) {
        setSelectedImageUrl(valid);
        return;
      }
    }
    if (variant.label) {
      const found = galleryImages.find(
        (img) =>
          img.legend &&
          img.legend.toLowerCase().includes(variant.label.toLowerCase())
      );
      if (found) {
        setSelectedImageUrl(found.url);
      }
    }
  }

  // Al seleccionar una característica (Color, Modelo, etc.)
  function handleSelectAttributeOption(groupId: number, valueId: number) {
    const currentAttrs = new Map<number, number>();
    for (const a of activeVariant?.attributes || []) {
      currentAttrs.set(a.groupId, a.valueId);
    }
    currentAttrs.set(groupId, valueId);

    let bestVariant: VariantInfo | null = null;
    let bestScore = -1;

    for (const v of product.variants) {
      const vAttrs = v.attributes || [];
      const hasTarget = vAttrs.some(
        (a) => a.groupId === groupId && a.valueId === valueId
      );
      if (!hasTarget) continue;

      let score = 0;
      for (const a of vAttrs) {
        if (currentAttrs.get(a.groupId) === a.valueId) {
          score++;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestVariant = v;
      }
    }

    if (bestVariant) {
      handleSelectVariant(bestVariant);
    }
  }

  function handleAddToCart() {
    if (isOutOfStock) return;
    addItem({
      productId: product.id,
      variantId: activeVariant?.id,
      variantLabel: activeVariant?.label,
      name: product.name,
      slug: product.slug,
      sku: activeVariant?.sku || product.sku,
      unitPriceTaxIncl: unitPriceIncl,
      quantity: Math.min(qty, effectiveStock),
      imageUrl: selectedImageUrl,
    });
  }

  const [priceInt, priceDec] = unitPriceIncl.toFixed(2).split(".");

  return (
    <>
      {/* Efecto ambient en desktop: foto activa gigante asomándose por la mitad izquierda con parallax al hacer scroll */}
      {selectedImageUrl &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            aria-hidden="true"
            className="hidden lg:block fixed left-0 top-[10%] w-[68vh] h-[68vh] xl:w-[76vh] xl:h-[76vh] max-w-[820px] max-h-[820px] pointer-events-none select-none z-0 opacity-[0.08] transition-opacity duration-500"
            style={{
              transform: `translate3d(-45%, ${Math.min(scrollY * 0.16, 220)}px, 0) rotate(${
                -6 + Math.min(scrollY * 0.012, 8)
              }deg)`,
            }}
          >
            <img
              src={selectedImageUrl}
              alt=""
              className="w-full h-full object-contain mix-blend-multiply"
            />
          </div>,
          document.body
        )}

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 bg-white lg:bg-[linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.88)_15%,#ffffff_32%)] rounded-3xl p-2 sm:p-6 overflow-x-clip">
        {/* COLUMNA IZQUIERDA: GALERÍA DE FOTOS APILADAS TIPO CARPETA CON FLECHAS, RATÓN Y ZOOM */}
        <div className="lg:col-span-6 space-y-3">
          <div
            onMouseMove={(e) => {
              if (galleryImages.length <= 1) return;
              if ((e.target as HTMLElement).closest("button[aria-label='Foto anterior'], button[aria-label='Foto siguiente']")) return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const ratio = Math.min(0.9999, Math.max(0, (e.clientX - rect.left) / rect.width));
              const nextIdx = Math.floor(ratio * galleryImages.length);
              const target = galleryImages[nextIdx];
              if (target && target.url !== selectedImageUrl) {
                setSelectedImageUrl(target.url);
              }
            }}
            onTouchStart={(e) => {
              if (galleryImages.length <= 1) return;
              touchGalleryStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (galleryImages.length <= 1 || touchGalleryStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchGalleryStartX.current;
              const delta = endX - touchGalleryStartX.current;
              touchGalleryStartX.current = null;
              if (Math.abs(delta) > 35) {
                const nextIdx =
                  delta < 0
                    ? (currentImageIndex + 1) % galleryImages.length
                    : (currentImageIndex - 1 + galleryImages.length) % galleryImages.length;
                setSelectedImageUrl(galleryImages[nextIdx].url);
              }
            }}
            className="relative group w-full aspect-square max-w-[560px] mx-auto bg-transparent flex items-center justify-center overflow-hidden"
          >
            {galleryImages.map((img, idx) => {
              const total = galleryImages.length;
              const pos = (idx - currentImageIndex + total) % total;
              const isActive = pos === 0;

              let translateX = 0;
              let translateY = 0;
              let rotate = 0;
              let scale = 1;
              let opacity = 1;
              let zIndex = 30;
              let pointerEvents: "auto" | "none" = "auto";

              if (pos === 1) {
                translateX = 24;
                translateY = 6;
                rotate = 5;
                scale = 0.94;
                opacity = 0.72;
                zIndex = 20;
              } else if (pos === 2) {
                translateX = 46;
                translateY = 12;
                rotate = 9;
                scale = 0.88;
                opacity = 0.44;
                zIndex = 10;
              } else if (pos === 3) {
                translateX = 64;
                translateY = 16;
                rotate = 13;
                scale = 0.83;
                opacity = 0.22;
                zIndex = 5;
              } else if (pos >= 4) {
                translateX = 72;
                translateY = 18;
                rotate = 14;
                scale = 0.8;
                opacity = 0;
                zIndex = 1;
                pointerEvents = "none";
              }

              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={
                    isActive
                      ? handleOpenLightbox
                      : (e) => handleSelectThumbnail(img.url, e)
                  }
                  style={{
                    zIndex,
                    opacity,
                    pointerEvents,
                    transform: `translate3d(${translateX}px, calc(-50% + ${translateY}px), 0) rotate(${rotate}deg) scale(${scale})`,
                  }}
                  className={`absolute left-1 top-1/2 w-[calc(100%-2.5rem)] sm:w-[calc(100%-4.5rem)] aspect-square flex items-center justify-center rounded-2xl bg-white border p-2 sm:p-3 overflow-hidden select-none transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? "border-slate-200 shadow-xl cursor-zoom-in hover:shadow-2xl"
                      : "border-slate-200/80 shadow-md cursor-pointer hover:border-purple-400"
                  }`}
                  title={isActive ? "Haz clic para ver la imagen en grande" : `Ver ${img.legend || `foto ${idx + 1}`}`}
                  aria-label={isActive ? "Ampliar imagen" : `Seleccionar foto ${idx + 1}`}
                >
                  <img
                    src={img.url}
                    alt={isActive ? product.name : img.legend || product.name}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                </button>
              );
            })}

            {/* Flechas Anterior / Siguiente para pasar fotos */}
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrevImage}
                  aria-label="Foto anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 hover:bg-purple-700 text-slate-800 hover:text-white border border-slate-200 shadow-lg flex items-center justify-center text-2xl font-black transition z-40"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={handleNextImage}
                  aria-label="Foto siguiente"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 hover:bg-purple-700 text-slate-800 hover:text-white border border-slate-200 shadow-lg flex items-center justify-center text-2xl font-black transition z-40"
                >
                  ›
                </button>
              </>
            )}

            {/* Botón visible Ampliar */}
            <div className="absolute bottom-3 right-3 flex justify-end pointer-events-none z-40">
              <button
                type="button"
                onClick={handleOpenLightbox}
                className="pointer-events-auto inline-flex items-center gap-1.5 bg-white/95 hover:bg-purple-700 text-slate-800 hover:text-white border border-slate-200 text-xs font-extrabold px-3 py-1.5 rounded-xl shadow-md transition"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Ampliar foto</span>
              </button>
            </div>
          </div>

          {/* Carrusel de Miniaturas inferiores */}
          {galleryImages.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1">
              {galleryImages.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={(e) => handleSelectThumbnail(img.url, e)}
                  className={`w-20 h-20 p-1 flex-shrink-0 bg-white transition ${
                    selectedImageUrl === img.url
                      ? "opacity-100 border-b-2 border-purple-600"
                      : "opacity-55 hover:opacity-100"
                  }`}
                  title={`Foto ${idx + 1}`}
                >
                  <img
                    src={img.url}
                    alt={img.legend}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: INFORMACIÓN, SELECTOR DE CARACTERÍSTICAS Y COMPRA */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            {(activeVariant?.ean13 || product.ean13) && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="bg-slate-100 px-2.5 py-1 rounded-lg font-medium">
                  EAN13: {activeVariant?.ean13 || product.ean13}
                </span>
              </div>
            )}

            <div className="flex items-start justify-between gap-3 sm:gap-4">
              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-black text-slate-900 leading-snug flex-1 min-w-0">
                {product.name}
              </h1>

              <div className="shrink-0 pt-0.5 flex flex-col items-end gap-1 select-none">
                <div className={`font-price inline-flex items-baseline gap-0.5 drop-shadow-sm ${priceInfo.onSale ? "text-[#e0245e]" : "text-[#8d41fd]"}`}>
                  <span className="animate-price-a text-3xl sm:text-4xl font-bold tracking-tight">
                    {priceInt}
                  </span>
                  <span className="animate-price-b text-lg sm:text-xl font-bold">
                    ,{priceDec}
                  </span>
                  <span className="animate-price-c text-xl sm:text-2xl font-bold text-[#f6a813] ml-0.5">
                    €
                  </span>
                </div>
                {priceInfo.onSale && (
                  <div className="flex items-center gap-1.5">
                    <s className="font-price text-sm sm:text-base font-semibold text-slate-400" aria-label={`Antes ${fmtEur(priceInfo.regularIncl)} €`}>
                      {fmtEur(priceInfo.regularIncl)} €
                    </s>
                    <span className="rounded-md bg-[#e0245e] text-white px-1.5 py-0.5 text-xs font-black">-{priceInfo.percentOff}%</span>
                  </div>
                )}
              </div>
            </div>

            <div className="py-1">
              <div className="grid grid-cols-3 gap-2">
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] font-bold text-slate-700">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="leading-tight">Pago 100% Seguro</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] font-bold text-slate-700">
                  <Truck className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="leading-tight">Envío con Seguimiento</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] font-bold text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="leading-tight">Garantía de Entrega</span>
                </div>
              </div>
            </div>

            {product.shortDescriptionParagraphs && product.shortDescriptionParagraphs.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2 text-sm text-slate-700 leading-relaxed">
                {product.shortDescriptionParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            )}

            {/* SELECTORES DE CARACTERÍSTICAS (Color, Caja, Tamaño, Modelo...) */}
            {attributeGroups.length > 0 ? (
              <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5 lg:gap-x-5 lg:gap-y-2 rounded-xl bg-slate-50/80 border border-slate-200/80 p-3">
                {attributeGroups.map((group) => {
                  const selectedValId = activeVariant?.attributes?.find(
                    (a) => a.groupId === group.groupId
                  )?.valueId;

                  const hasVisualSwatches = group.options.some(
                    (o) => Boolean(o.swatchUrl || o.colorHex)
                  );

                  return (
                    <div key={group.groupId} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 shrink-0">
                        {group.groupName}:
                        {hasVisualSwatches && selectedValId != null && (
                          <span className="ml-1 normal-case tracking-normal font-bold text-slate-900">
                            {group.options.find((o) => o.valueId === selectedValId)?.valueName}
                          </span>
                        )}
                      </label>

                      {group.options.length > 6 && !hasVisualSwatches ? (
                        <select
                          value={selectedValId ?? ""}
                          onChange={(e) =>
                            handleSelectAttributeOption(group.groupId, Number(e.target.value))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                        >
                          {group.options.map((opt) => (
                            <option key={opt.valueId} value={opt.valueId}>
                              {opt.valueName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {group.options.map((opt) => {
                            const isSelected = selectedValId === opt.valueId;
                            const isPhotoOnly = Boolean(opt.isPhoto && opt.swatchUrl);
                            return (
                              <button
                                key={opt.valueId}
                                type="button"
                                title={opt.valueName}
                                aria-label={opt.valueName}
                                onClick={() =>
                                  handleSelectAttributeOption(group.groupId, opt.valueId)
                                }
                                className={`inline-flex items-center justify-center rounded-lg border transition-all duration-150 active:scale-[0.98] ${
                                  isPhotoOnly
                                    ? "p-0.5 overflow-hidden"
                                    : "gap-1.5 px-2.5 py-1.5 text-[11px] font-bold"
                                } ${
                                  isSelected
                                    ? isPhotoOnly
                                      ? "bg-white border-purple-600 ring-2 ring-purple-500/30 shadow-sm"
                                      : "bg-slate-900 text-white border-slate-900 shadow-sm"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-purple-500 hover:text-purple-700"
                                }`}
                              >
                                {opt.swatchUrl && (
                                  <img
                                    src={opt.swatchUrl}
                                    alt={opt.valueName}
                                    className={isPhotoOnly ? "w-12 h-12 object-contain rounded-md bg-white shrink-0" : "w-5 h-5 object-contain rounded bg-white shrink-0"}
                                  />
                                )}
                                {!opt.swatchUrl && opt.colorHex && (
                                  <span
                                    className={`w-4 h-4 rounded-sm border shrink-0 shadow-2xs ${
                                      isSelected ? "border-white/70" : "border-slate-400"
                                    }`}
                                    style={{ background: opt.colorHex }}
                                  />
                                )}
                                {!isPhotoOnly && (
                                  <span className="leading-tight">{opt.valueName}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : product.variants.length > 1 ? (
              <div className="space-y-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 p-4">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Opción
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {product.variants.map((v) => {
                    const isSelected = selectedVariantId === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(v)}
                        className={`inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all duration-150 active:scale-[0.98] ${
                          isSelected
                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                            : "bg-white text-slate-700 border-slate-200 hover:border-purple-500 hover:text-purple-700"
                        }`}
                      >
                        {v.imageUrl && (
                          <img
                            src={v.imageUrl}
                            alt={v.label}
                            className="w-6 h-6 object-contain bg-white"
                          />
                        )}
                        <span>{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {ribbonProducts.length > 0 && (
              <div className="hero-ribbon-wrap relative overflow-hidden py-1">
                <div className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-12 bg-gradient-to-r from-white to-transparent z-20" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-12 bg-gradient-to-l from-white to-transparent z-20" />

                <div className={ribbonProducts.length > 1 ? "animate-hero-ribbon flex w-max will-change-transform" : "flex gap-3"}>
                  {(ribbonProducts.length > 1 ? [...ribbonProducts, ...ribbonProducts] : ribbonProducts).map((item, rIdx) => (
                    <div key={`${item.id}-${rIdx}`} className="shrink-0 pr-3 w-[135px] sm:w-[155px]">
                      <Link
                        href={item.href}
                        className="group bg-white rounded-2xl border border-slate-200 hover:border-purple-500 hover:shadow-md transition overflow-hidden flex flex-col h-full"
                      >
                        <ProductCardGallery images={item.imageUrls} alt={item.name} />
                        <div className="p-2 flex flex-col gap-0.5">
                          <p className="text-[11px] font-bold text-slate-800 line-clamp-2 group-hover:text-purple-700 leading-snug">
                            {item.name}
                          </p>
                          <PriceTag priceIncl={Number(item.priceIncl)} regularIncl={item.regularIncl ? Number(item.regularIncl) : null} />
                        </div>
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-purple-50 to-amber-50 border border-purple-200/80 px-4 py-3 text-xs">
              <span className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4" />
              </span>
              <div className="leading-snug">
                <p className="font-extrabold text-slate-900">
                  5% de descuento en tu primer pedido con el código{" "}
                  <span className="inline-block bg-purple-700 text-white px-2 py-0.5 rounded-md font-mono tracking-wider">
                    MENOS-5
                  </span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Aplícalo en el checkout antes de finalizar tu compra.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-4">
            <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="px-3.5 py-2.5 text-sm font-bold hover:bg-slate-100"
              >
                -
              </button>
              <span className="px-4 py-2.5 text-sm font-bold">{qty}</span>
              <button
                type="button"
                disabled={isOutOfStock || qty >= effectiveStock}
                onClick={() => setQty(Math.min(effectiveStock, qty + 1))}
                className="px-3.5 py-2.5 text-sm font-bold hover:bg-slate-100 disabled:opacity-40"
              >
                +
              </button>
            </div>

            <TransformerAddButton onClick={handleAddToCart} disabled={isOutOfStock} className="flex-1" />
          </div>
        </div>
      </div>

      {/* MODAL LIGHTBOX FULLSCREEN PARA VER LAS FOTOS MÁS GRANDES Y PASARLAS */}
      {lightboxOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Visor ampliado de fotos del producto"
            className="fixed inset-0 z-[99999] bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 select-none"
            onClick={handleCloseLightbox}
          >
            {/* Barra superior con título y botón de cierre */}
            <div
              className="w-full max-w-6xl mx-auto flex items-center justify-between text-white shrink-0 pb-2 z-10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="truncate pr-4">
                <p className="text-base font-extrabold truncate">{product.name}</p>
                {activeVariant && (
                  <p className="text-xs text-slate-400">
                    {activeVariant.label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleCloseLightbox}
                className="bg-white/15 hover:bg-red-600 text-white text-xs font-black px-4 py-2.5 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <X className="w-3.5 h-3.5" />
                  <span>Cerrar</span>
                </span>
                <span className="text-[10px] opacity-75">(Esc)</span>
              </button>
            </div>

            {/* Área Central: Foto Grande con Flechas Laterales */}
            <div
              className="relative flex-1 min-h-0 w-full max-w-6xl mx-auto flex items-center justify-center my-2"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Flecha Anterior en Lightbox */}
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={handlePrevImage}
                  aria-label="Foto anterior"
                  className="absolute left-2 sm:left-4 z-20 w-14 h-14 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-950 shadow-2xl flex items-center justify-center text-3xl font-black transition backdrop-blur-md cursor-pointer"
                >
                  ‹
                </button>
              )}

              {/* Foto ampliada */}
              <img
                src={selectedImageUrl || galleryImages[0]?.url || "/placeholder-toy.svg"}
                alt={product.name}
                className="max-h-full max-w-full object-contain rounded-2xl bg-white p-3 shadow-2xl"
              />

              {/* Flecha Siguiente en Lightbox */}
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextImage}
                  aria-label="Foto siguiente"
                  className="absolute right-2 sm:right-4 z-20 w-14 h-14 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-950 shadow-2xl flex items-center justify-center text-3xl font-black transition backdrop-blur-md cursor-pointer"
                >
                  ›
                </button>
              )}
            </div>

            {/* Tira inferior de Miniaturas dentro del Lightbox */}
            {galleryImages.length > 1 && (
              <div
                className="w-full max-w-4xl mx-auto flex items-center justify-center gap-3 overflow-x-auto py-2 shrink-0 z-10"
                onClick={(e) => e.stopPropagation()}
              >
                {galleryImages.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={(e) => handleSelectThumbnail(img.url, e)}
                    className={`w-16 h-16 rounded-xl border-2 p-1 bg-white flex-shrink-0 transition cursor-pointer ${
                      selectedImageUrl === img.url
                        ? "border-amber-400 ring-2 ring-amber-300 scale-110 shadow-lg"
                        : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                    title={`Foto ${idx + 1}`}
                  >
                    <img
                      src={img.url}
                      alt={img.legend}
                      className="w-full h-full object-contain pointer-events-none"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}

      {/* Barra sticky en móvil con el botón Añadir al carrito (efecto Transformer pixel art) */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-3.5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_30px_rgba(15,23,42,0.16)] flex items-center gap-3">
        <div className="shrink-0 flex flex-col justify-center">
          {priceInfo.onSale && (
            <s className="font-price text-[11px] font-semibold text-slate-400 leading-none mb-0.5">{fmtEur(priceInfo.regularIncl)} €</s>
          )}
          <div className={`flex items-baseline font-price ${priceInfo.onSale ? "text-[#e0245e]" : "text-[#8d41fd]"}`}>
            <span className="text-lg font-black leading-none">
              {priceInt}
            </span>
            <span className="text-xs font-bold">
              ,{priceDec}
            </span>
            <span className="text-xs font-bold text-[#f6a813] ml-0.5">
              €
            </span>
          </div>
          <div className="mt-1 inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setQty(Math.max(1, qty - 1))}
              className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition"
              aria-label="Menos cantidad"
            >
              -
            </button>
            <span className="px-2.5 py-1 text-xs font-extrabold text-slate-900 min-w-[20px] text-center">{qty}</span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= effectiveStock}
              onClick={() => setQty(Math.min(effectiveStock, qty + 1))}
              className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition disabled:opacity-40"
              aria-label="Más cantidad"
            >
              +
            </button>
          </div>
        </div>
        <TransformerAddButton onClick={handleAddToCart} disabled={isOutOfStock} compact className="flex-1 min-h-[46px]" />
      </div>
    </>
  );
}
