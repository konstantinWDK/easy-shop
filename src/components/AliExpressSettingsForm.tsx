"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  csrfToken: string;
  settings: {
    configured: boolean;
    appKey: string;
    hasSecret: boolean;
    hasToken: boolean;
    tokenExpiresAt: Date | null;
  };
}

export function AliExpressSettingsForm({ csrfToken, settings }: Props) {
  const router = useRouter();
  const [appKey, setAppKey] = useState(settings.appKey);
  const [appSecret, setAppSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/aliexpress/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, appKey: appKey.trim(), appSecret: appSecret.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || "Error al guardar."); return; }
      setMessage("Credenciales guardadas ✓");
      setAppSecret("");
      router.refresh();
    } catch { setError("Error de red."); }
    finally { setLoading(false); }
  }

  async function startAuth() {
    setAuthLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/aliexpress/auth-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || "Error."); return; }
      window.open(data.url, "_blank");
    } catch { setError("Error de red."); }
    finally { setAuthLoading(false); }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">App Key</span>
          <input
            value={appKey}
            onChange={(e) => setAppKey(e.target.value)}
            placeholder="Tu App Key"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            App Secret {settings.hasSecret && "(ya guardado — deja vacío para mantener)"}
          </span>
          <input
            value={appSecret}
            onChange={(e) => setAppSecret(e.target.value)}
            type="password"
            placeholder={settings.hasSecret ? "••••••••" : "Tu App Secret"}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={loading || !appKey.trim()}
            className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl"
          >
            {loading ? "Guardando…" : "Guardar credenciales"}
          </button>
          {message && <span className="font-bold text-emerald-600">{message}</span>}
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
        <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Autorización OAuth</h3>
        <div className="flex items-center gap-3">
          <span className={`w-2.5 h-2.5 rounded-full ${settings.hasToken ? "bg-emerald-500" : "bg-slate-300"}`} />
          <span className="font-semibold">
            {settings.hasToken
              ? `Token activo${settings.tokenExpiresAt ? ` (caduca: ${new Date(settings.tokenExpiresAt).toLocaleDateString("es-ES")})` : ""}`
              : "Sin autorizar"}
          </span>
        </div>
        <p className="text-slate-500">
          Vincula tu cuenta de AliExpress para poder ver tus pedidos desde el panel.
        </p>
        <button
          type="button"
          onClick={startAuth}
          disabled={authLoading || !settings.configured}
          className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl"
        >
          {authLoading ? "Abriendo…" : settings.hasToken ? "Re-autorizar cuenta" : "Autorizar cuenta de AliExpress"}
        </button>
        {!settings.configured && (
          <p className="text-amber-600 font-semibold">Guarda primero el App Key y App Secret.</p>
        )}
      </div>

      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
    </div>
  );
}
