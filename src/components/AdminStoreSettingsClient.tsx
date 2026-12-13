"use client";

import React, { useState } from "react";
import type { StoreConfig } from "@/lib/store-config";

export function AdminStoreSettingsClient({
  initialConfig,
  csrfToken,
}: {
  initialConfig: StoreConfig;
  csrfToken: string;
}) {
  const [form, setForm] = useState<StoreConfig>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/store", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          storeName: form.storeName,
          tagline: form.tagline,
          logoUrl: form.logoUrl || null,
          primaryColor: form.primaryColor,
          accentColor: form.accentColor,
          theme: "default",
          announcementText: form.announcementText,
          contactEmail: form.contactEmail,
          footerDescription: form.footerDescription || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Error guardando la configuración" });
      } else {
        setMsg({ type: "ok", text: "Configuración de tienda guardada y aplicada." });
      }
    } catch {
      setMsg({ type: "err", text: "Error de red al guardar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-3xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Nombre de la tienda</label>
          <input
            type="text"
            required
            value={form.storeName}
            onChange={(e) => setForm({ ...form, storeName: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Eslogan / Subtítulo</label>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Email de contacto</label>
          <input
            type="email"
            required
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">URL del logotipo (opcional)</label>
          <input
            type="text"
            placeholder="/uploads/logo.png"
            value={form.logoUrl || ""}
            onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Color primario</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={form.primaryColor}
              onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
              className="h-10 w-14 rounded border border-slate-300 cursor-pointer"
            />
            <input
              type="text"
              value={form.primaryColor}
              onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Color de acento</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
              className="h-10 w-14 rounded border border-slate-300 cursor-pointer"
            />
            <input
              type="text"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Barra de aviso superior</label>
        <input
          type="text"
          value={form.announcementText}
          onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
          className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Descripción en el pie de página</label>
        <textarea
          rows={3}
          value={form.footerDescription}
          onChange={(e) => setForm({ ...form, footerDescription: e.target.value })}
          className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
        />
      </div>

      {msg && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-bold ${
            msg.type === "ok" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold disabled:opacity-50"
      >
        {saving ? "Guardando..." : "Guardar apariencia"}
      </button>
    </form>
  );
}
