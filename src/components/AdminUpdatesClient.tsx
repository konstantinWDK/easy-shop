"use client";

import React, { useState } from "react";
import type { CoreUpdateStatus } from "@/lib/core-update";
import type { FleetTarget } from "@/app/api/admin/updates/route";

interface DeployResult {
  uuid: string;
  name: string;
  ok: boolean;
  status: number;
  detail: string;
}

export function AdminUpdatesClient({
  initialCore,
  fleetConfigured,
  targets,
  csrfToken,
}: {
  initialCore: CoreUpdateStatus;
  fleetConfigured: boolean;
  targets: FleetTarget[];
  csrfToken: string;
}) {
  const [core, setCore] = useState<CoreUpdateStatus>(initialCore);
  const [checking, setChecking] = useState(false);
  const [running, setRunning] = useState(false);
  const [selfMessage, setSelfMessage] = useState<string | null>(null);
  const [results, setResults] = useState<DeployResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshStatus() {
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/updates", { cache: "no-store" });
      const json = await res.json();
      if (json.core) setCore(json.core);
    } catch {
      setError("No se pudo comprobar si hay actualizaciones en GitHub.");
    } finally {
      setChecking(false);
    }
  }

  async function triggerSelfUpdate() {
    setRunning(true);
    setError(null);
    setSelfMessage(null);
    try {
      const res = await fetch("/api/admin/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, mode: "self" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo lanzar la actualización.");
      } else {
        setSelfMessage(json.selfMessage || "Actualización iniciada.");
      }
    } catch {
      setError("Error de red al iniciar la actualización.");
    } finally {
      setRunning(false);
    }
  }

  async function triggerFleetDeploy(uuid?: string) {
    setRunning(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, mode: "fleet", ...(uuid ? { uuid } : {}) }),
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
      {/* Tarjeta 1: Estado del Core Easy Shop + Botón 1-clic */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-slate-900">Núcleo Easy Shop</h2>
              {core.updateAvailable ? (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                  Nueva versión disponible
                </span>
              ) : core.latestSha ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  Actualizado
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Repositorio origen:{" "}
              <a
                href={`https://github.com/${core.upstreamRepo}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono underline hover:text-slate-800"
              >
                {core.upstreamRepo}
              </a>
            </p>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={refreshStatus}
            className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 disabled:opacity-50"
          >
            {checking ? "Comprobando..." : "Buscar actualizaciones"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div>
            <p className="text-slate-500 font-semibold">Versión instalada</p>
            <p className="font-mono font-bold text-slate-900 mt-0.5">
              v{core.currentVersion} {core.currentSha ? `(${core.currentSha.slice(0, 7)})` : ""}
            </p>
          </div>
          <div>
            <p className="text-slate-500 font-semibold">Última en Easy Shop</p>
            {core.latestSha ? (
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                <a href={core.latestUrl || "#"} target="_blank" rel="noreferrer" className="hover:underline">
                  {core.latestSha.slice(0, 7)}
                </a>
                {core.latestMessage ? ` — ${core.latestMessage}` : ""}
              </p>
            ) : (
              <p className="text-amber-700 mt-0.5">{core.error || "Sin comprobar"}</p>
            )}
          </div>
        </div>

        {core.selfUpdateMode !== "none" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-600">
              {core.selfUpdateMode === "github-sync"
                ? "Modo fork: sincroniza tu repo con Easy Shop (GitHub Actions) y redespliega."
                : "Modo directo: redespliega esta tienda desde Easy Shop vía webhook de Coolify."}
            </p>
            <button
              type="button"
              disabled={running}
              onClick={triggerSelfUpdate}
              className={`px-4 py-2.5 rounded-xl text-xs font-black text-white disabled:opacity-50 ${
                core.updateAvailable
                  ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                  : "bg-slate-900 hover:bg-slate-800"
              }`}
            >
              {running ? "Actualizando..." : "⬇️ Actualizar esta tienda ahora"}
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1.5">
            <p className="font-bold text-slate-800">Activar actualización automática en 1 clic:</p>
            <p>
              Añade <code className="font-mono">COOLIFY_DEPLOY_WEBHOOK</code> (instalación directa) o{" "}
              <code className="font-mono">GITHUB_SYNC_REPO</code> +{" "}
              <code className="font-mono">GITHUB_SYNC_TOKEN</code> (repo propio con{" "}
              <code className="font-mono">sync-upstream.yml</code>) en las variables de entorno.
            </p>
          </div>
        )}
      </div>

      {/* Tarjeta 2: Actualización en lote (Flota Coolify) */}
      {fleetConfigured && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Flota de tiendas conectadas ({targets.length})
              </h2>
              <p className="text-xs text-slate-500">
                Lanza un redeploy simultáneo en todas tus apps de Coolify.
              </p>
            </div>
            <button
              type="button"
              disabled={running || targets.length === 0}
              onClick={() => triggerFleetDeploy()}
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
                  onClick={() => triggerFleetDeploy(t.uuid)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 disabled:opacity-50"
                >
                  Actualizar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {selfMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          ✅ {selfMessage}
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
