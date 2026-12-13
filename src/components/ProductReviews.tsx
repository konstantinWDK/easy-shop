"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export interface PublicReview {
  id: number;
  author: string;
  rating: number;
  text: string;
  images: string[];
  variantLabel: string | null;
  reviewedAt: string | null;
}

const Stars = ({ n, size = "text-sm" }: { n: number; size?: string }) => (
  <span className={`${size} tracking-tight`} aria-label={`${n} de 5 estrellas`}>
    <span className="text-amber-400">{"★".repeat(Math.round(n))}</span>
    <span className="text-slate-300">{"★".repeat(5 - Math.round(n))}</span>
  </span>
);

/** Opiniones con fotos en la ficha del producto (solo las activas). */
export function ProductReviews({ reviews }: { reviews: PublicReview[] }) {
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const allPhotos = useMemo(
    () =>
      reviews.flatMap((r) =>
        r.images.map((url) => ({
          url,
          author: r.author,
          variantLabel: r.variantLabel,
        }))
      ),
    [reviews]
  );

  useEffect(() => {
    if (zoomIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomIndex(null);
      else if (e.key === "ArrowRight")
        setZoomIndex((prev) => (prev === null ? null : (prev + 1) % allPhotos.length));
      else if (e.key === "ArrowLeft")
        setZoomIndex((prev) =>
          prev === null ? null : (prev - 1 + allPhotos.length) % allPhotos.length
        );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomIndex, allPhotos.length]);

  if (!reviews.length) return null;
  const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  const list = showAll ? reviews : reviews.slice(0, 4);
  const activePhoto = zoomIndex !== null ? allPhotos[zoomIndex] : null;

  return (
    <section id="opiniones" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">Opiniones con fotos</h2>
        <Stars n={avg} size="text-lg" />
        <span className="text-sm font-bold text-slate-700">{avg.toFixed(1).replace(".", ",")}</span>
        <span className="text-sm text-slate-500">({reviews.length})</span>
      </div>
      <p className="-mt-2 mb-4 text-xs text-slate-500">Fotos y opiniones de compradores de este mismo artículo.</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {list.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <strong className="text-slate-800">{r.author}</strong>
              <Stars n={r.rating} />
              {r.reviewedAt && (
                <span className="text-xs text-slate-500">
                  {new Date(r.reviewedAt).toLocaleDateString("es-ES", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
            {r.variantLabel && <p className="mt-0.5 text-xs text-slate-500">{r.variantLabel}</p>}
            {r.text && <p className="mt-2 text-sm leading-relaxed text-slate-700 whitespace-pre-line">{r.text}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {r.images.map((u) => {
                const idx = allPhotos.findIndex((p) => p.url === u && p.author === r.author);
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setZoomIndex(idx >= 0 ? idx : 0)}
                    className="overflow-hidden rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-zoom-in"
                    aria-label="Ampliar foto de la opinión"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={u}
                      alt={`Foto de ${r.author}`}
                      loading="lazy"
                      className="h-20 w-20 object-cover transition hover:scale-105"
                    />
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      {reviews.length > 4 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-4 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:border-purple-500 hover:text-purple-700"
        >
          {showAll ? "Ver menos" : `Ver las ${reviews.length} opiniones`}
        </button>
      )}

      {activePhoto &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Visor ampliado de fotos de opiniones"
            className="fixed inset-0 z-[99999] bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 select-none"
            onClick={() => setZoomIndex(null)}
          >
            {/* Barra superior */}
            <div
              className="w-full max-w-5xl mx-auto flex items-center justify-between text-white shrink-0 pb-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="truncate pr-4">
                <p className="text-sm sm:text-base font-extrabold truncate">
                  Foto de {activePhoto.author}
                </p>
                <p className="text-xs text-slate-400">
                  Foto {(zoomIndex ?? 0) + 1} de {allPhotos.length}
                  {activePhoto.variantLabel ? ` · ${activePhoto.variantLabel}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomIndex(null)}
                className="bg-white/15 hover:bg-red-600 text-white text-xs font-black px-3.5 py-2 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
                <span>Cerrar</span>
              </button>
            </div>

            {/* Imagen centrada adaptada al viewport */}
            <div
              className="relative flex-1 min-h-0 w-full max-w-5xl mx-auto flex items-center justify-center my-2"
              onClick={(e) => e.stopPropagation()}
            >
              {allPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomIndex((prev) =>
                      prev === null ? 0 : (prev - 1 + allPhotos.length) % allPhotos.length
                    )
                  }
                  aria-label="Foto anterior"
                  className="absolute left-1 sm:left-3 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-purple-600 text-slate-900 hover:text-white shadow-lg flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.url}
                alt={`Foto de ${activePhoto.author}`}
                className="max-h-[calc(100dvh-180px)] max-w-full w-auto h-auto object-contain rounded-2xl shadow-2xl"
              />

              {allPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomIndex((prev) => (prev === null ? 0 : (prev + 1) % allPhotos.length))
                  }
                  aria-label="Foto siguiente"
                  className="absolute right-1 sm:right-3 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-purple-600 text-slate-900 hover:text-white shadow-lg flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Miniaturas inferiores */}
            {allPhotos.length > 1 && (
              <div
                className="w-full max-w-5xl mx-auto flex items-center justify-center gap-2 overflow-x-auto pt-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {allPhotos.map((p, idx) => (
                  <button
                    key={`${p.url}-${idx}`}
                    type="button"
                    onClick={() => setZoomIndex(idx)}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 overflow-hidden bg-white shrink-0 transition cursor-pointer ${
                      idx === zoomIndex
                        ? "border-amber-400 ring-2 ring-amber-300 scale-105"
                        : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
    </section>
  );
}
