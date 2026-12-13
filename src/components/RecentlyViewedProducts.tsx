"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";

export interface ViewedProductSummary {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  priceIncl: string;
  imageUrl: string;
  stock: number;
  categoryName?: string | null;
}

const STORAGE_KEY = "juguetesmax_recently_viewed_v2";
const MAX_RECENT_ITEMS = 10;

export function RecentlyViewedProducts({
  currentProduct,
}: {
  currentProduct: ViewedProductSummary;
}) {
  const [recentProducts, setRecentProducts] = useState<ViewedProductSummary[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      let parsed: ViewedProductSummary[] = [];
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data)) {
          parsed = data.filter(
            (item) =>
              item &&
              typeof item.id === "number" &&
              typeof item.slug === "string" &&
              typeof item.name === "string"
          );
        }
      }

      // Show products viewed before the current one (excluding current product)
      const others = parsed.filter((item) => item.id !== currentProduct.id);
      setRecentProducts(others.slice(0, 8));

      // Save current product at the front of the list for subsequent page views
      const updated = [currentProduct, ...others].slice(0, MAX_RECENT_ITEMS);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors in private browsing
    }
  }, [currentProduct.id, currentProduct.slug, currentProduct.name]);

  const handleClearHistory = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([currentProduct]));
      setRecentProducts([]);
    } catch {
      setRecentProducts([]);
    }
  };

  if (recentProducts.length === 0) {
    return null;
  }

  return (
    <section className="pt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700">
            Tu Historial de Navegación
          </span>
          <h2 className="inline-flex items-center gap-2 text-xl font-black text-slate-900">
            <Eye className="w-5 h-5 text-purple-600" />
            <span>Productos Vistos Recientemente</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={handleClearHistory}
          className="text-xs font-bold text-slate-500 hover:text-red-600 transition"
        >
          Limpiar historial
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
        {recentProducts.map((item) => (
          <Link
            key={item.id}
            href={`/producto/${item.slug}`}
            className="group bg-white rounded-2xl border border-slate-200 hover:border-purple-500 hover:shadow-xl transition overflow-hidden flex flex-col"
          >
            <div className="relative aspect-square bg-white p-4 flex items-center justify-center border-b border-slate-100">
              <img
                src={item.imageUrl || "/legacy-media/products/placeholder.svg"}
                alt={item.name}
                className="max-h-full max-w-full object-contain group-hover:scale-105 transition"
              />
            </div>

            <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
              <div>
                {item.categoryName && (
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-purple-600 truncate">
                    {item.categoryName}
                  </span>
                )}
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-purple-700 mt-0.5">
                  {item.name}
                </h3>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-base font-black text-slate-900">{item.priceIncl} €</span>
                <span className="text-[11px] font-bold text-purple-700 group-hover:translate-x-0.5 transition">
                  Ver →
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

