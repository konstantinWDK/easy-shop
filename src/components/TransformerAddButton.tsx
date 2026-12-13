"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShoppingCart, Check } from "lucide-react";

interface TransformerAddButtonProps {
  onClick: () => void;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
}

/**
 * Botón "Añadir al carrito" con animación de robot Transformer en pixel art
 * que recorre el botón transformando su color a su paso.
 * Calcula dinámicamente el ancho exacto del botón con ResizeObserver para que el robot
 * recorra siempre de lado a lado tanto en móvil como en escritorio.
 */
export function TransformerAddButton({
  onClick,
  className = "",
  compact = false,
  disabled = false,
}: TransformerAddButtonProps) {
  const [justAdded, setJustAdded] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [btnWidth, setBtnWidth] = useState<number | null>(null);

  useEffect(() => {
    if (!btnRef.current) return;
    const update = () => {
      if (btnRef.current) setBtnWidth(btnRef.current.offsetWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(btnRef.current);
    return () => ro.disconnect();
  }, []);

  const handleClick = () => {
    if (disabled) return;
    onClick();
    setJustAdded(true);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try { navigator.vibrate([25, 15, 25]); } catch {}
    }
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  const travelPx = btnWidth ? Math.max(btnWidth - 14, 160) : compact ? 220 : 300;

  if (disabled) {
    return (
      <button
        ref={btnRef}
        type="button"
        disabled
        className={`inline-flex items-center justify-center gap-2 bg-slate-200 text-slate-500 font-extrabold rounded-xl border border-slate-300 cursor-not-allowed ${
          compact ? "py-3 px-4 text-xs min-h-[46px]" : "py-3.5 px-6 text-sm min-h-[50px]"
        } ${className}`}
      >
        <span>Sin stock</span>
      </button>
    );
  }

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      style={{ "--btn-travel": `${travelPx}px` } as React.CSSProperties}
      className={`group relative overflow-hidden inline-flex items-center justify-center gap-2 bg-[#8d41fd] hover:bg-[#752ce8] text-white font-extrabold rounded-xl shadow-md transition-all active:scale-[0.98] cursor-pointer ${
        compact ? "py-3 px-4 text-xs min-h-[46px]" : "py-3.5 px-6 text-sm min-h-[50px]"
      } ${className}`}
    >
      {/* Capa de barrido de color que transforma el botón tras el robot */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
          justAdded
            ? "opacity-100 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600"
            : "animate-transformer-sweep bg-gradient-to-r from-[#5b21b6] via-[#f6a813] to-[#7c3aed] opacity-90"
        }`}
      />

      {/* Borde pixelado sutil en el barrido */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(255,255,255,0.75) 1px, transparent 1px)",
          backgroundSize: "6px 6px",
        }}
      />

      {/* Robot Transformer Pixel Art pasando por encima del botón */}
      {!justAdded && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1 animate-transformer-pass"
        >
          {/* Estela pixel art detrás del robot */}
          <span className="flex flex-col gap-0.5 opacity-90">
            <span className="w-1.5 h-1.5 bg-[#f6a813] block" />
            <span className="w-2.5 h-1.5 bg-cyan-300 -ml-1 block" />
            <span className="w-1.5 h-1.5 bg-white block" />
          </span>

          {/* Sprite Pixel Art 16x16 de Robot Transformer */}
          <svg
            viewBox="0 0 16 16"
            width={compact ? 24 : 28}
            height={compact ? 24 : 28}
            shapeRendering="crispEdges"
            className="animate-pixel-bob drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
          >
            {/* Antenas / cresta dorada */}
            <rect x="4" y="0" width="1" height="2" fill="#f6a813" />
            <rect x="11" y="0" width="1" height="2" fill="#f6a813" />
            <rect x="7" y="1" width="2" height="1" fill="#f6a813" />
            {/* Casco */}
            <rect x="5" y="2" width="6" height="4" fill="#2563eb" />
            <rect x="4" y="3" width="1" height="2" fill="#1e40af" />
            <rect x="11" y="3" width="1" height="2" fill="#1e40af" />
            {/* Visor cian brillante */}
            <rect x="6" y="3" width="4" height="1" fill="#38bdf8" />
            {/* Mascarilla plateada */}
            <rect x="6" y="4" width="4" height="2" fill="#e2e8f0" />
            {/* Hombreras Transformer */}
            <rect x="1" y="6" width="3" height="3" fill="#ef4444" />
            <rect x="12" y="6" width="3" height="3" fill="#ef4444" />
            <rect x="2" y="6" width="1" height="1" fill="#f6a813" />
            <rect x="13" y="6" width="1" height="1" fill="#f6a813" />
            {/* Torso / Pecho con núcleo energético */}
            <rect x="4" y="6" width="8" height="5" fill="#dc2626" />
            <rect x="5" y="7" width="6" height="2" fill="#38bdf8" />
            <rect x="7" y="7" width="2" height="2" fill="#fef08a" />
            {/* Brazos */}
            <rect x="1" y="9" width="2" height="3" fill="#94a3b8" />
            <rect x="13" y="9" width="2" height="3" fill="#94a3b8" />
            {/* Cinturón */}
            <rect x="5" y="11" width="6" height="1" fill="#f6a813" />
            {/* Piernas */}
            <rect x="4" y="12" width="3" height="3" fill="#1d4ed8" />
            <rect x="9" y="12" width="3" height="3" fill="#1d4ed8" />
            {/* Pies */}
            <rect x="3" y="15" width="4" height="1" fill="#e2e8f0" />
            <rect x="9" y="15" width="4" height="1" fill="#e2e8f0" />
          </svg>
        </span>
      )}

      {/* Contenido del botón por encima del barrido */}
      <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-sm font-black">
        {justAdded ? (
          <>
            <Check className="w-4 h-4 animate-bounce" />
            <span>¡Añadido!</span>
          </>
        ) : (
          <>
            <ShoppingCart className="w-4 h-4" />
            <span>Añadir al carrito</span>
          </>
        )}
      </span>
    </button>
  );
}
