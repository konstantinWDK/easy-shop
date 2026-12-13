"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquarePlus } from "lucide-react";

export function CustomerNewSupportThread({
  csrfToken,
  orders,
}: {
  csrfToken: string;
  orders: Array<{ id: number; reference: string; createdAt: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSent(false);
    if (!subject.trim() || !message.trim()) {
      setError("Indica un asunto y escribe tu consulta.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/customer/crm/new", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          orderId: orderId ? Number(orderId) : null,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo enviar la consulta.");
        return;
      }
      setSubject("");
      setMessage("");
      setOrderId("");
      setSent(true);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setSent(false);
            setError("");
            setOpen((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-500 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl shadow-sm transition"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{open ? "Cerrar formulario" : "Nueva consulta / Contactar"}</span>
        </button>

        {sent && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
            <Check className="w-4 h-4" />
            <span>Consulta enviada al equipo de Atención al Cliente</span>
          </span>
        )}
      </div>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 sm:p-5 space-y-3"
        >
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Asunto *
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ej. Consulta sobre mi envío o producto..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>

            {orders.length > 0 && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Pedido relacionado (opcional)
                </label>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                  <option value="">Consulta general</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      Pedido {o.reference} ({o.createdAt})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Mensaje *
            </label>
            <textarea
              required
              rows={4}
              maxLength={5000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Cuéntanos en qué podemos ayudarte..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl transition"
            >
              {loading ? "Enviando..." : "Enviar consulta →"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 px-3 py-2"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
