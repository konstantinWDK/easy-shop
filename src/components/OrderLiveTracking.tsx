"use client";

import React, { useState } from "react";

type Checkpoint = {
  time: number;
  timeFormatted: string;
  title: string;
  description: string;
  actionCode?: string;
  nodeDesc?: string;
};

type TrackingData = {
  ok: boolean;
  trackingNumber: string;
  status: string;
  statusDesc: string;
  carrier: string;
  carrierPhone?: string;
  originCountry?: string;
  destCountry?: string;
  checkpoints: Checkpoint[];
  latestEvent?: string;
  latestEventTime?: string;
  error?: string;
};

export function OrderLiveTracking({
  trackingNumber,
  carrier,
  orderReference,
  buttonLabel = "📦 Ver seguimiento en vivo",
  className = "",
  autoOpen = false,
}: {
  trackingNumber: string;
  carrier?: string | null;
  orderReference?: string;
  buttonLabel?: string;
  className?: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<TrackingData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadTracking() {
    if (!trackingNumber) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tracking?number=${encodeURIComponent(trackingNumber.trim())}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "No se pudo consultar el seguimiento.");
      setData(j);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next && !data && !loading) {
      loadTracking();
    }
  }

  const isDelivered = data?.status === "DELIVERED" || (data?.statusDesc && /entregado/i.test(data.statusDesc));
  const isDelivering = data?.status === "DELIVERING" || (data?.statusDesc && /reparto|tránsito/i.test(data.statusDesc));

  return (
    <div className={`inline-block ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs transition shadow-2xs cursor-pointer"
      >
        <span>{buttonLabel}</span>
        <span className="text-[10px] opacity-80 font-mono">({trackingNumber})</span>
        <svg
          className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm text-left max-w-xl animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div>
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span>📍 Seguimiento en tiempo real</span>
                {orderReference && <span className="text-slate-400 font-normal">· Pedido {orderReference}</span>}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                Nº de envío: <strong className="text-slate-700">{trackingNumber}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={loadTracking}
              className="text-[10px] text-purple-700 hover:text-purple-900 font-bold underline disabled:opacity-50"
            >
              {loading ? "Actualizando..." : "↻ Actualizar"}
            </button>
          </div>

          {loading && !data && (
            <div className="py-6 text-center text-xs text-slate-500 space-y-2">
              <div className="inline-block w-5 h-5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
              <p>Consultando el estado del paquete con el operador logístico...</p>
            </div>
          )}

          {error && !loading && (
            <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs">
              {error}
            </div>
          )}

          {data && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Estado actual
                  </span>
                  <span
                    className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      isDelivered
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : isDelivering
                        ? "bg-blue-100 text-blue-800 border border-blue-300"
                        : "bg-amber-100 text-amber-800 border border-amber-300"
                    }`}
                  >
                    {isDelivered ? "✓ Entregado" : data.statusDesc || "En tránsito"}
                  </span>
                </div>
                {(data.carrier || carrier) && (
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                      Empresa de reparto
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      🚚 {data.carrier || carrier}
                    </span>
                    {data.carrierPhone && (
                      <span className="block text-[10px] text-slate-500">
                        Tel: {data.carrierPhone}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Hitos / Checkpoints */}
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-bold text-slate-700">
                  Historial de movimientos ({data.checkpoints.length}):
                </p>

                {data.checkpoints.length === 0 ? (
                  <p className="text-xs text-slate-500 italic bg-white p-3 rounded-xl border border-slate-100">
                    El envío está registrado y en proceso de clasificación en nuestro centro logístico. Los movimientos aparecerán aquí en cuanto avance.
                  </p>
                ) : (
                  <div className="relative border-l-2 border-purple-200 ml-2 pl-4 space-y-3 max-h-64 overflow-y-auto pr-2">
                    {data.checkpoints.map((cp, idx) => (
                      <div key={idx} className="relative text-xs">
                        <div
                          className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
                            idx === 0 ? "bg-purple-600 ring-2 ring-purple-200" : "bg-slate-300"
                          }`}
                        />
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className={`font-bold ${idx === 0 ? "text-purple-900 font-extrabold" : "text-slate-800"}`}>
                            {cp.description || cp.title}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">{cp.timeFormatted}</span>
                        </div>
                        {cp.title && cp.title !== cp.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{cp.title}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
