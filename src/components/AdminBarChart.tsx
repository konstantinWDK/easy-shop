"use client";

import React, { useState } from "react";

export interface BarDatum {
  label: string; // "nov 26"
  value: number;
  detail?: string; // texto extra del tooltip
}

/**
 * Columnas de una sola serie (sin leyenda: el título la nombra).
 * Marcas finas (≤24px) con extremo redondeado de 4px sobre la base, rejilla discreta,
 * etiqueta directa solo en el máximo y el último mes, tooltip al pasar el ratón y vista de tabla.
 */
export function AdminBarChart({
  title,
  subtitle,
  data,
  color = "#2a78d6",
  format = (n: number) => n.toLocaleString("es-ES"),
}: {
  title: string;
  subtitle?: string;
  data: BarDatum[];
  color?: string;
  format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 640;
  const H = 220;
  const pad = { top: 22, right: 8, bottom: 26, left: 36 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = (() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    const m = max / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  })();
  const ticks = [0, nice / 2, nice];
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.min(24, Math.max(4, slot - 2));
  const y = (v: number) => pad.top + plotH - (v / nice) * plotH;
  const maxIdx = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const labelEvery = data.length > 13 ? 3 : data.length > 7 ? 2 : 1;
  const total = data.reduce((a, d) => a + d.value, 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          <p className="text-[11px] text-slate-500">
            {subtitle ? `${subtitle} · ` : ""}Total del periodo: <strong className="text-slate-700">{format(total)}</strong>
          </p>
        </div>
        <button onClick={() => setTable(!table)} className="text-[11px] font-bold text-slate-500 hover:text-slate-900">
          {table ? "Ver gráfico" : "Ver tabla"}
        </button>
      </div>

      {table ? (
        <div className="max-h-[220px] overflow-y-auto">
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.label}>
                  <td className="py-1.5 text-slate-600">{d.label}</td>
                  <td className="py-1.5 text-right font-bold text-slate-900">{format(d.value)}</td>
                  <td className="py-1.5 pl-3 text-right text-slate-500">{d.detail || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}`} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
                <text x={pad.left - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill="#94a3b8">
                  {format(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = pad.left + slot * i + slot / 2;
              const h = Math.max(0, y(0) - y(d.value));
              const x = cx - barW / 2;
              const r = Math.min(4, h, barW / 2);
              const top = y(0) - h;
              // Solo el extremo de datos va redondeado; la base queda recta sobre el eje.
              const path =
                h > 0
                  ? `M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${y(0)} Z`
                  : "";
              const showLabel = d.value > 0 && (i === maxIdx || i === data.length - 1);
              return (
                <g key={d.label}>
                  {/* zona de hover más ancha que la barra */}
                  <rect x={pad.left + slot * i} y={pad.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
                  {path && <path d={path} fill={color} opacity={hover === null || hover === i ? 1 : 0.45} pointerEvents="none" />}
                  {showLabel && (
                    <text x={cx} y={top - 5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#334155" pointerEvents="none">
                      {format(d.value)}
                    </text>
                  )}
                  {i % labelEvery === 0 || i === data.length - 1 ? (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize={10} fill="#64748b" pointerEvents="none">
                      {d.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <line x1={pad.left} x2={W - pad.right} y1={y(0)} y2={y(0)} stroke="#cbd5e1" strokeWidth={1} />
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900 text-white text-[11px] px-2.5 py-1.5 shadow-lg whitespace-nowrap"
              style={{ left: `${((pad.left + slot * hover + slot / 2) / W) * 100}%`, top: `${(y(data[hover].value) / H) * 100}%` }}
            >
              <span className="font-bold">{data[hover].label}</span> · {format(data[hover].value)}
              {data[hover].detail ? <span className="block text-slate-300">{data[hover].detail}</span> : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
