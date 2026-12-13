"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export interface RefundablePayment {
  id: number;
  provider: string;
  method: string;
  transactionId: string | null;
  amount: number;
  testMode: boolean;
  /** hay credenciales de su pasarela (en su modo) para devolverlo desde aquí */
  refundable: boolean;
}

const PROVIDER_LABEL: Record<string, string> = {
  paypal: "PayPal",
  braintree: "Braintree",
  stripe: "Stripe",
  manual: "Manual",
};

/** Formulario de reembolso: por PayPal (incluye tarjeta vía PrestaShop Checkout) o registro manual. */
export function AdminOrderRefund({
  orderId,
  csrfToken,
  available,
  payments,
}: {
  orderId: number;
  csrfToken: string;
  available: number;
  payments: RefundablePayment[];
}) {
  const router = useRouter();
  const onlinePayment = payments.find((p) => (p.provider === "paypal" || p.provider === "stripe") && p.transactionId);
  const canUseGateway = Boolean(onlinePayment?.refundable);
  const gatewayName = onlinePayment ? PROVIDER_LABEL[onlinePayment.provider] || onlinePayment.provider : "la pasarela";
  const [mode, setMode] = useState<"gateway" | "manual">(canUseGateway ? "gateway" : "manual");
  const [amount, setAmount] = useState(available.toFixed(2));
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [updateState, setUpdateState] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  if (available <= 0) {
    return <p className="text-xs font-semibold text-slate-500">Este pedido ya está reembolsado por completo.</p>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDone("");
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0 || value > available + 0.001) {
      setError(`Importe entre 0,01 y ${available.toFixed(2)} €.`);
      return;
    }
    const label =
      mode === "gateway"
        ? `Se devolverán ${value.toFixed(2)} € al cliente por ${gatewayName}${onlinePayment?.testMode ? " (SANDBOX, sin dinero real)" : ""}. Esta acción no se puede deshacer. ¿Continuar?`
        : `Se registrará un reembolso manual de ${value.toFixed(2)} € (sin mover dinero). ¿Continuar?`;
    if (!window.confirm(label)) return;

    setLoading(true);
    try {
      const res = await fetch("/api/admin/orders/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          orderId,
          amount: value,
          reason: reason.trim() || undefined,
          mode,
          paymentId: mode === "gateway" ? onlinePayment?.id : undefined,
          notifyCustomer: notify,
          updateState,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo reembolsar.");
        return;
      }
      setDone(
        `Reembolso ${data.status === "COMPLETED" ? "completado" : `en estado ${data.status}`}${
          data.emailSent ? " y cliente avisado" : ""
        } ✓`
      );
      setReason("");
      router.refresh();
    } catch {
      setError("Error de red.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-xs">
      <div className="flex flex-wrap gap-2">
        <label
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
            mode === "gateway" ? "border-emerald-500 bg-emerald-50" : "border-slate-200"
          } ${!canUseGateway ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          <input
            type="radio"
            name="mode"
            disabled={!canUseGateway}
            checked={mode === "gateway"}
            onChange={() => setMode("gateway")}
          />
          <span>
            <strong>Devolver por {gatewayName}{onlinePayment?.testMode ? " (sandbox)" : ""}</strong>
            <span className="block text-[10px] text-slate-500">
              {onlinePayment
                ? `Transacción ${onlinePayment.transactionId} · ${onlinePayment.method}`
                : "Sin transacción online (pasarela antigua o transferencia)"}
              {onlinePayment && !canUseGateway ? ` · faltan credenciales de ${gatewayName}${onlinePayment.testMode ? " sandbox" : ""}` : ""}
            </span>
          </span>
        </label>
        <label
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
            mode === "manual" ? "border-slate-900 bg-slate-50" : "border-slate-200"
          }`}
        >
          <input type="radio" name="mode" checked={mode === "manual"} onChange={() => setMode("manual")} />
          <span>
            <strong>Registrar manual</strong>
            <span className="block text-[10px] text-slate-500">Hecho en otra pasarela, transferencia…</span>
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Importe (máx. {available.toFixed(2)} €)</span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold"
          />
        </label>
        <button
          type="button"
          onClick={() => setAmount(available.toFixed(2))}
          className="text-[11px] font-bold text-brand-600 hover:underline pb-2"
        >
          Total
        </button>
      </div>

      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        maxLength={2000}
        placeholder="Motivo (se incluye en el email al cliente y en la nota de PayPal)"
        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
      />

      <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Avisar al cliente por email
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={updateState} onChange={(e) => setUpdateState(e.target.checked)} />
          Cambiar estado a Reembolsado / Reembolso parcial
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={loading}
          className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl"
        >
          {loading ? "Procesando…" : mode === "gateway" ? `Reembolsar por ${gatewayName}` : "Registrar reembolso"}
        </button>
        {done && <span className="font-bold text-emerald-600">{done}</span>}
        {error && <span className="font-bold text-red-600">{error}</span>}
      </div>
    </form>
  );
}

/** Escribir al cliente desde el pedido (con plantilla o personalizado) o dejar una nota interna. */
export function AdminOrderMessage({
  orderId,
  csrfToken,
  templates = [],
  initialShippingNumber = "",
}: {
  orderId: number;
  csrfToken: string;
  templates?: Array<{ value: string; label: string; group: string }>;
  initialShippingNumber?: string;
}) {
  const router = useRouter();
  const [source, setSource] = useState("");
  const [trackingCode, setTrackingCode] = useState(initialShippingNumber);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const groups = Array.from(new Set(templates.map((t) => t.group)));

  async function renderTemplateFromSource(value: string, overrideTracking?: string) {
    setError("");
    try {
      const res = await fetch("/api/admin/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "render",
          source: value,
          orderId,
          shippingNumber: (overrideTracking ?? trackingCode).trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "No se pudo cargar la plantilla.");
      setSubject(data.subject || "");
      setBody(data.body || "");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function applyTemplate(value: string) {
    setSource(value);
    setError("");
    if (!value) return;
    if (body.trim() && !window.confirm("Se sustituirá el texto que has escrito. ¿Continuar?")) return;
    await renderTemplateFromSource(value);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDone("");
    if (!body.trim()) {
      setError("Escribe un mensaje.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/orders/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, orderId, body, isPrivate, subject: isPrivate ? undefined : subject.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo enviar.");
        return;
      }
      setBody("");
      setSubject("");
      setSource("");
      setDone(isPrivate ? "Nota interna guardada ✓" : data.emailSent ? "Mensaje enviado al cliente ✓" : "Guardado, pero el email no se pudo enviar");
      router.refresh();
    } catch {
      setError("Error de red.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 text-xs">
      {!isPrivate && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              maxLength={120}
              placeholder="Código de seguimiento (para incrustar en plantilla)…"
              className="flex-1 min-w-[220px] rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            {source && (
              <button
                type="button"
                onClick={() => renderTemplateFromSource(source, trackingCode)}
                className="rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700 transition"
              >
                Insertar código en plantilla
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-[220px_1fr] gap-2">
          <select value={source} onChange={(e) => applyTemplate(e.target.value)} className="rounded-xl border border-slate-300 px-2.5 py-2">
            <option value="">✍️ Mensaje personalizado</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {templates
                  .filter((t) => t.group === g)
                  .map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={200}
            placeholder="Asunto (opcional)"
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          </div>
        </div>
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={6}
        maxLength={10000}
        placeholder={isPrivate ? "Nota interna (el cliente no la ve)…" : "Mensaje para el cliente (se envía por email y aparece en su cuenta)…"}
        className={`w-full rounded-xl border px-3 py-2 text-sm ${isPrivate ? "border-amber-300 bg-amber-50" : "border-slate-300"}`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          Nota interna (no se envía)
        </label>
        <button type="submit" disabled={loading} className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl">
          {loading ? "Enviando…" : isPrivate ? "Guardar nota" : "Enviar al cliente →"}
        </button>
        {done && <span className="font-bold text-emerald-600">{done}</span>}
        {error && <span className="font-bold text-red-600">{error}</span>}
      </div>
    </form>
  );
}
