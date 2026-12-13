"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

/** Importa ahora los correos de clientes nuevos del buzón info@. */
export function SupportFetchMailButton({ csrfToken }: { csrfToken: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState(false);

  async function run() {
    setLoading(true);
    setMsg("");
    setError(false);
    try {
      const res = await fetch("/api/admin/support/fetch-mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(true);
        setMsg(data?.error || "No se pudo leer el correo.");
        return;
      }
      const skipped = Object.values(data.skipped || {}).reduce((a: number, b) => a + Number(b), 0);
      setMsg(
        data.imported
          ? `${data.imported} correo(s) nuevo(s) de clientes · ${skipped} descartado(s)`
          : `Sin correos nuevos de clientes (${skipped} descartados)`
      );
      router.refresh();
    } catch {
      setError(true);
      setMsg("Error de red.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {msg && <span className={`text-xs font-bold ${error ? "text-red-600" : "text-emerald-600"}`}>{msg}</span>}
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition"
      >
        {loading ? "Comprobando…" : "✉️ Comprobar correo"}
      </button>
    </div>
  );
}
