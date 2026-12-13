import React from "react";
import Link from "next/link";
import { Tag } from "lucide-react";
import type { Promotion } from "@/lib/promotions";

/** Banner de una promoción automática por cantidad (p. ej. Pack Cars). */
export function PromoBanner({ promo, href }: { promo: Pick<Promotion, "id" | "minQty" | "percent" | "pitch">; href?: string }) {
  return (
    <div
      data-mascot-avoid
      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-2xl border-2 border-orange-300 bg-gradient-to-r from-orange-50 via-amber-50 to-purple-50 px-4 py-3"
    >
      <div className="flex items-center gap-3">
        <span className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-xl bg-orange-500 text-white text-lg font-black shadow-sm">
          -{promo.percent}%
        </span>
        <div>
          <p className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-orange-600" />
            Pack: {promo.minQty} o más = -{promo.percent}% en todos
          </p>
          <p className="text-xs text-slate-600">{promo.pitch}. Se aplica solo en el carrito, puedes mezclar modelos.</p>
        </div>
      </div>
      {href && (
        <Link href={href} className="sm:ml-auto text-xs font-bold text-orange-700 hover:text-orange-800 underline underline-offset-2 whitespace-nowrap">
          Ver todos los modelos →
        </Link>
      )}
    </div>
  );
}
