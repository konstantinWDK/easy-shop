"use client";

import React, { useRef, useState } from "react";

interface ProductCardGalleryProps {
  images: string[];
  alt: string;
  badge?: React.ReactNode;
}

/**
 * Galería optimizada para tarjetas de listado (máx. 3 imágenes):
 * - Efecto apilado con las fotos secundarias asomando por detrás.
 * - Al mover el ratón de izquierda a derecha sobre la foto, cambia entre las imágenes.
 * - En móvil soporta deslizamiento táctil (swipe) izquierda/derecha sin abrir el enlace.
 */
export function ProductCardGallery({ images, alt, badge }: ProductCardGalleryProps) {
  const imgs = (images.length > 0 ? images : ["/legacy-media/products/placeholder.svg"]).slice(0, 3);
  const [activeIdx, setActiveIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = imgs.length;
  const safeIdx = Math.min(activeIdx, count - 1);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(0.9999, Math.max(0, (e.clientX - rect.left) / rect.width));
    const next = Math.floor(ratio * count);
    if (next !== safeIdx) setActiveIdx(next);
  };

  const handleMouseLeave = () => {
    if (safeIdx !== 0) setActiveIdx(0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (count <= 1 || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 28) {
      e.preventDefault();
      e.stopPropagation();
      setActiveIdx((prev) => (delta < 0 ? (prev + 1) % count : (prev - 1 + count) % count));
    }
  };

  const backImg1 = count > 1 ? imgs[(safeIdx + 1) % count] : null;
  const backImg2 = count > 2 ? imgs[(safeIdx + 2) % count] : null;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative img-wow-wrap aspect-square bg-white p-3.5 sm:p-4 flex items-center justify-center border-b border-slate-100 overflow-hidden select-none"
    >
      {/* Tarjetas apiladas detrás (efecto capas) cuando el producto tiene 2 o 3 fotos */}
      {backImg2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 sm:inset-6 rounded-2xl bg-slate-50 border border-slate-200/80 shadow-sm -rotate-3 -translate-x-2 translate-y-1 opacity-75 overflow-hidden flex items-center justify-center p-2 transition-transform duration-300 group-hover:-rotate-6 group-hover:-translate-x-3"
        >
          <img src={backImg2} alt="" loading="lazy" className="max-h-full max-w-full object-contain opacity-65" />
        </div>
      )}
      {backImg1 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 sm:inset-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm rotate-3 translate-x-2 translate-y-0.5 opacity-85 overflow-hidden flex items-center justify-center p-2 transition-transform duration-300 group-hover:rotate-6 group-hover:translate-x-3"
        >
          <img src={backImg1} alt="" loading="lazy" className="max-h-full max-w-full object-contain opacity-75" />
        </div>
      )}

      {/* Imagen principal activa */}
      <div className="relative z-10 w-full h-full rounded-2xl bg-white flex items-center justify-center p-1.5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]">
        <img
          src={imgs[safeIdx]}
          alt={alt}
          loading="lazy"
          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300 ease-out"
        />
      </div>

      {badge}

      {/* Indicadores de foto (solo si hay más de 1 imagen) */}
      {count > 1 && (
        <div className="absolute bottom-2 inset-x-0 z-20 flex items-center justify-center gap-1 pointer-events-none">
          {imgs.map((_, idx) => (
            <span
              key={idx}
              className={`h-1 rounded-full transition-all duration-200 ${
                idx === safeIdx
                  ? "w-4 bg-[#8d41fd] shadow-sm"
                  : "w-1.5 bg-slate-300/90"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

