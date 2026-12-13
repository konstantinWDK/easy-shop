"use client";

import React, { useState } from "react";
import Link from "next/link";
import { adminUrl } from "@/lib/urls";

interface PayPalAccountInfo {
  name: string;
  role: "primary" | "legacy";
  clientId: string;
  mode: string;
  webhookId?: string;
  webhookUrl?: string;
  statusText: string;
}

interface PayPalStats {
  totalRevenue: number;
  orderCount: number;
  refundCount: number;
  refundTotal: number;
}

interface PayPalOrderRow {
  id: number;
  reference: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  paypalOrderId: string | null;
  stateName: string;
  stateColor: string;
  createdAt: string;
  testMode: boolean;
}

interface Props {
  primaryAccount: PayPalAccountInfo;
  legacyAccount: PayPalAccountInfo | null;
  stats: PayPalStats;
  recentOrders: PayPalOrderRow[];
}

export function AdminPayPalDashboard({ primaryAccount, legacyAccount, stats, recentOrders }: Props) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    primary?: { ok: boolean; appId?: string; error?: string; latencyMs?: number };
    legacy?: { ok: boolean; appId?: string; error?: string; latencyMs?: number };
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");

  function copyToClipboard(key: string, text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  }

  async function runConnectionTest() {
    setTesting(true);
    try {
      const res = await fetch("/api/admin/paypal/test", { method: "POST" });
      const data = await res.json();
      if (data?.ok) {
        setTestResult({
          primary: data.primary,
          legacy: data.legacy,
        });
      }
    } catch {
      setTestResult({
        primary: { ok: false, error: "Error de red al comprobar conexión" },
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y botón de prueba rápida */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-black text-slate-900">Pasarela PayPal</h1>
            <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              MODO {primaryAccount.mode.toUpperCase()}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestión de cuentas conectadas, recepción de pagos en vivo y trazabilidad de pedidos históricos.
          </p>
        </div>
        <button
          onClick={runConnectionTest}
          disabled={testing}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50"
        >
          {testing ? (
            <>
              <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Comprobando API PayPal...
            </>
          ) : (
            <>⚡ Probar conexión en vivo</>
          )}
        </button>
      </div>

      {/* Resultados de prueba de conexión */}
      {testResult && (
        <div className="p-4 rounded-2xl border bg-slate-50 border-slate-200 space-y-2 text-xs">
          <p className="font-extrabold text-slate-900 flex items-center gap-2">
            <span>Diagnóstico de APIs PayPal</span>
            <span className="text-[10px] text-slate-400 font-normal">({new Date().toLocaleTimeString("es-ES")})</span>
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {testResult.primary && (
              <div
                className={`p-3 rounded-xl border ${
                  testResult.primary.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-900"
                }`}
              >
                <p className="font-bold">
                  🟢 Cuenta Activa ({primaryAccount.name}):{" "}
                  {testResult.primary.ok ? "Conexión Exitosa" : "Error de Conexión"}
                </p>
                {testResult.primary.ok ? (
                  <p className="text-[11px] mt-0.5 opacity-90">
                    Token OAuth2 generado correctamente · App ID:{" "}
                    <span className="font-mono">{testResult.primary.appId}</span> · Latencia:{" "}
                    {testResult.primary.latencyMs}ms
                  </p>
                ) : (
                  <p className="text-[11px] mt-0.5 text-red-700">{testResult.primary.error}</p>
                )}
              </div>
            )}

            {testResult.legacy && (
              <div
                className={`p-3 rounded-xl border ${
                  testResult.legacy.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <p className="font-bold">
                  🟡 Cuenta Histórica (Legacy):{" "}
                  {testResult.legacy.ok ? "Conexión Exitosa (Soporte activo)" : "Aviso de Conexión"}
                </p>
                {testResult.legacy.ok ? (
                  <p className="text-[11px] mt-0.5 opacity-90">
                    Token OAuth2 disponible para reembolsos antiguos · App ID:{" "}
                    <span className="font-mono">{testResult.legacy.appId}</span> · Latencia:{" "}
                    {testResult.legacy.latencyMs}ms
                  </p>
                ) : (
                  <p className="text-[11px] mt-0.5 text-amber-800">{testResult.legacy.error}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tarjetas resumen (Dashboard rápido) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Cobrado (PayPal)</p>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats.totalRevenue.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Facturación acumulada por PayPal</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pedidos por PayPal</p>
          <p className="text-2xl font-black text-slate-900 mt-2">{stats.orderCount}</p>
          <p className="text-[11px] text-slate-400 mt-1">Órdenes pagadas en la tienda</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Reembolsos PayPal</p>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats.refundTotal.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{stats.refundCount} devoluciones tramitadas</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Webhook Oficial</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span className="text-base font-black text-slate-900 truncate">
              {primaryAccount.webhookId ? "Conectado" : "Pendiente"}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 font-mono truncate">
            {primaryAccount.webhookId || "Sin Webhook ID"}
          </p>
        </div>
      </div>

      {/* Detalle de Cuentas Configuradas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Cuenta Activa */}
        <div className="bg-white rounded-2xl border-2 border-emerald-400/40 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                🟢 Cuenta Activa Principal
              </span>
              <h2 className="text-base font-black text-slate-900 mt-1">{primaryAccount.name}</h2>
              <p className="text-xs text-slate-500">
                Todos los nuevos pedidos de la tienda cobran directamente en esta cuenta.
              </p>
            </div>
            <span className="px-2 py-1 rounded bg-slate-100 text-[10px] font-mono font-bold text-slate-700">
              Live
            </span>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 text-[10px] uppercase font-bold block mb-1">Client ID Público</span>
              <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 font-mono text-[11px] break-all">
                <span className="flex-1 truncate">{primaryAccount.clientId}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("primary_cid", primaryAccount.clientId)}
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700 shrink-0 transition"
                >
                  {copiedKey === "primary_cid" ? "✓ Copiado" : "Copiar"}
                </button>
              </div>
            </div>

            {primaryAccount.webhookId && (
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block mb-1">Webhook ID Registrado</span>
                <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 font-mono text-[11px]">
                  <span className="flex-1">{primaryAccount.webhookId}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard("primary_wh", primaryAccount.webhookId || "")}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700 shrink-0 transition"
                  >
                    {copiedKey === "primary_wh" ? "✓ Copiado" : "Copiar"}
                  </button>
                </div>
              </div>
            )}

            <div>
              <span className="text-slate-400 text-[10px] uppercase font-bold block mb-1">URL de Notificaciones (Webhook)</span>
              <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 font-mono text-[11px] break-all">
                <span className="flex-1">{primaryAccount.webhookUrl || "https://example.com/api/paypal/webhook"}</span>
                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(
                      "webhook_url",
                      primaryAccount.webhookUrl || "https://example.com/api/paypal/webhook"
                    )
                  }
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700 shrink-0 transition"
                >
                  {copiedKey === "webhook_url" ? "✓ Copiado" : "Copiar"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Cuenta Histórica / Legacy */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-900">
                🟡 Cuenta Histórica (Legacy)
              </span>
              <h2 className="text-base font-black text-slate-900 mt-1">{legacyAccount?.name || "Cuenta Previa"}</h2>
              <p className="text-xs text-slate-500">
                Preservada en el sistema para permitir consultas y reembolsos de pedidos antiguos.
              </p>
            </div>
            <span className="px-2 py-1 rounded bg-slate-100 text-[10px] font-mono font-bold text-slate-700">
              Fallback
            </span>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
            {legacyAccount ? (
              <>
                <div>
                  <span className="text-slate-400 text-[10px] uppercase font-bold block mb-1">Client ID Histórico</span>
                  <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 font-mono text-[11px] break-all">
                    <span className="flex-1 truncate">{legacyAccount.clientId}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard("legacy_cid", legacyAccount.clientId)}
                      className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700 shrink-0 transition"
                    >
                      {copiedKey === "legacy_cid" ? "✓ Copiado" : "Copiar"}
                    </button>
                  </div>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 space-y-1">
                  <p className="font-bold">🛡️ Protección de Pedidos Anteriores</p>
                  <p>
                    Cuando desde el panel de administración gestionas un reembolso de un pedido hecho antes del cambio,
                    el backend recurre automáticamente a esta cuenta si la orden no figura en la nueva, evitando
                    errores 404.
                  </p>
                </div>
              </>
            ) : (
              <p className="text-slate-400 py-4">No hay cuenta legacy registrada.</p>
            )}
          </div>
        </div>
      </div>

      {/* Tabla de Últimos Pedidos por PayPal */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Últimos Pedidos Cobrados por PayPal</h2>
            <p className="text-xs text-slate-500">Transacciones procesadas a través de la pasarela</p>
          </div>
          <Link href={adminUrl("/orders")} className="text-xs font-bold text-brand-600 hover:underline">
            Ver todos los pedidos →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Ref.</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">ID PayPal (Order)</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Importe</th>
                <th className="px-4 py-3">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-slate-900">
                    <Link href={adminUrl(`/orders/${o.id}`)} className="text-brand-600 hover:underline">
                      {o.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-slate-900">{o.customerName}</span>
                    <span className="text-[10px] text-slate-400 block">{o.customerEmail}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                    {o.paypalOrderId || <span className="text-slate-400 italic">No registrado</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: o.stateColor ? `${o.stateColor}20` : "#f1f5f9",
                        color: o.stateColor || "#334155",
                      }}
                    >
                      {o.stateName || "Completado"}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-extrabold text-slate-900">{o.amount.toFixed(2)} €</td>
                  <td className="px-4 py-3 text-slate-500">{o.createdAt}</td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Aún no hay pedidos registrados con PayPal.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
