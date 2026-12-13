"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";

export function CustomerCrmReply({
  threadId,
  csrfToken,
}: {
  threadId: number;
  csrfToken: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    if (!body.trim()) {
      setError("Escribe tu mensaje.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/customer/crm/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, threadId, body }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo enviar el mensaje.");
        return;
      }
      setBody("");
      setSaved(true);
      router.refresh();
    } catch {
      setError("Error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={5000}
        placeholder="Escribe un mensaje al equipo de Easy Shop..."
        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={loading}
          className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-[11px] font-bold px-4 py-2 rounded-xl transition"
        >
          {loading ? "Enviando..." : "Enviar mensaje →"}
        </button>
        {saved && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
            <span>Enviado</span>
            <Check className="w-3.5 h-3.5" />
          </span>
        )}
        {error && <span className="text-[11px] font-bold text-red-600">{error}</span>}
      </div>
    </form>
  );
}
