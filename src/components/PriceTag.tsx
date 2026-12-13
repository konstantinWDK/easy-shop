import React from "react";
import { fmtEur } from "@/lib/pricing";

/**
 * Precio de una tarjeta o ficha: si hay rebaja, el precio anterior tachado y el % de descuento.
 * Sin hooks: sirve en componentes de servidor y de cliente.
 */
export function PriceTag({
  priceIncl,
  regularIncl,
  size = "card",
  className = "",
}: {
  priceIncl: number;
  regularIncl?: number | null;
  size?: "card" | "page";
  className?: string;
}) {
  const onSale = regularIncl != null && regularIncl > priceIncl + 0.004;
  const [int, dec] = fmtEur(priceIncl).split(",");
  const pct = onSale ? Math.round((1 - priceIncl / (regularIncl as number)) * 100) : 0;
  const big = size === "page";
  return (
    <div className={`font-price flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className="flex items-baseline">
        <span className={`animate-price-a font-black ${onSale ? "text-[#e0245e]" : "text-[#8d41fd]"} ${big ? "text-4xl sm:text-5xl" : "text-lg sm:text-xl"}`}>{int}</span>
        <span className={`animate-price-b font-bold ${onSale ? "text-[#e0245e]" : "text-[#8d41fd]"} ${big ? "text-xl sm:text-2xl" : "text-xs sm:text-sm"}`}>,{dec}</span>
        <span className={`animate-price-c font-bold text-[#f6a813] ml-0.5 ${big ? "text-2xl sm:text-3xl" : "text-sm sm:text-base"}`}>€</span>
      </span>
      {onSale && (
        <>
          <s className={`font-semibold text-slate-400 ${big ? "text-lg sm:text-xl" : "text-[11px] sm:text-xs"}`} aria-label={`Antes ${fmtEur(regularIncl as number)} €`}>
            {fmtEur(regularIncl as number)} €
          </s>
          <span className={`rounded-md bg-[#e0245e] text-white font-black ${big ? "px-2 py-0.5 text-sm" : "px-1.5 py-px text-[10px] sm:text-[11px]"}`}>-{pct}%</span>
        </>
      )}
    </div>
  );
}
