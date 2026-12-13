"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminCrmReply({
  threadId,
  csrfToken,
  currentStatus,
}: {
  threadId: number;
  csrfToken: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [status, setStatus] = useState(currentStatus === "open" || currentStatus === "pending2" ? "pending1" : currentStatus);
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved("");
    if (body.trim().length < 1) {
      setError("Escribe una respuesta antes de enviar.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/crm/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, threadId, body, status, isPrivate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo guardar la respuesta.");
        return;
      }
      setBody("");
      setSaved(
        isPrivate
          ? "Nota interna guardada ✓"
          : data?.emailSent
          ? "Guardado y email enviado ✓"
          : data?.emailSkipped
          ? "Guardado ✓ (email no enviado: SMTP sin configurar)"
          : "Guardado ✓"
      );
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={5}
        maxLength={10000}
        placeholder={isPrivate ? "Nota interna (el cliente no la ve)..." : "Escribe la respuesta al cliente..."}
        className={`w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 ${
          isPrivate ? "border-amber-300 bg-amber-50" : "border-slate-300"
        }`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
        >
          <option value="open">🟢 Abierta</option>
          <option value="pending2">🔵 Atendido / En gestión</option>
          <option value="pending1">🟡 A la espera de cliente</option>
          <option value="closed">⚪ Cerrada</option>
        </select>
        <button
          type="submit"
          disabled={loading}
          className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
        >
          {loading ? "Enviando..." : isPrivate ? "Guardar nota" : "Enviar respuesta →"}
        </button>
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          Nota interna
        </label>
        {saved && <span className="text-xs font-bold text-emerald-600">{saved}</span>}
        {error && <span className="text-xs font-bold text-red-600">{error}</span>}
      </div>
    </form>
  );
}
