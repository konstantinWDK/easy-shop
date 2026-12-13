"use client";

import React, { useState } from "react";
import type { FleetTarget } from "@/app/api/admin/updates/route";

interface DeployResult {
  uuid: string;
  name: string;
  ok: boolean;
  status: number;
  detail: string;
}

export function AdminUpdatesClient({
  configured,
  targets,
  csrfToken,
}: {
  configured: boolean;
  targets: FleetTarget[];
  csrfToken: string;
}) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<DeployResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function triggerDeploy(uuid?: string) {
    setRunning(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, ...(uuid ? { uuid } : {}) }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo iniciar la actualización.");
      } else {
        setResults(json.results || []);
      }
    } catch {
      setError("Error de red al conectar con el servidor.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {!configured ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 space-y-2">
          <p className="font-bold">Configuración de actualización centralizada pendiente</p>
          <p className="text-xs">
            Para actualizar todas tus tiendas conectadas desde aquí con un clic, añade en las variables de entorno:
          </p>
          <pre className="bg-white/80 border border-amber-200 rounded-xl p-3 text-xs font-mono overflow-x-auto">
{`COOLIFY_URL="https://tu-coolify.tudominio.com"
COOLIFY_API_TOKEN="tu-token-api"
COOLIFY_APP_UUIDS="uuid-tienda-1:Juguetes MAX,uuid-tienda-2:Easy Shop"`}
          </pre>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tiendas conectadas ({targets.length})
              </h2>
              <p className="text-xs text-slate-500">
                Lanza un redeploy desde la última versión del repositorio core Easy Shop.
              </p>
            </div>
            <button
              type="button"
              disabled={running || targets.length === 0}
              onClick={() => triggerDeploy()}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black disabled:opacity-50"
            >
              {running ? "Actualizando..." : "🚀 Actualizar todas las tiendas"}
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {targets.map((t) => (
              <div key={t.uuid} className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{t.name}</p>
                  <p className="text-xs font-mono text-slate-400">{t.uuid}</p>
                </div>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => triggerDeploy(t.uuid)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 disabled:opacity-50"
                >
                  Actualizar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {results && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Resultado</h3>
          {results.map((r) => (
            <div
              key={r.uuid}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between ${
                r.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
              }`}
            >
              <span>{r.name}</span>
              <span>{r.detail}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
