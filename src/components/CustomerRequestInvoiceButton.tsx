"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Check } from "lucide-react";

export function CustomerRequestInvoiceButton({
  orderId,
  orderReference,
  csrfToken,
}: {
  orderId: number;
  orderReference: string;
  csrfToken: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleRequest() {
    if (loading || done) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/customer/invoice-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo solicitar.");
        return;
      }
      setDone(true);
      router.refresh();
    } catch {
      setError("Error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
        <Check className="w-3.5 h-3.5" />
        <span>Factura solicitada</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleRequest}
        disabled={loading}
        title={`Solicitar factura del pedido ${orderReference}`}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold px-2.5 py-1 transition disabled:opacity-50"
      >
        <FileText className="w-3 h-3 text-purple-600" />
        <span>{loading ? "Solicitando..." : "Solicitar factura"}</span>
      </button>
      {error && <span className="text-[11px] font-semibold text-red-600">{error}</span>}
    </span>
  );
}
