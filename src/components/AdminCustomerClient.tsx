"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

async function post(csrfToken: string, body: object) {
  const res = await fetch("/api/admin/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Error");
  return data;
}

export function AdminCustomerEdit({
  csrfToken,
  customer,
}: {
  csrfToken: string;
  customer: { id: number; firstName: string; lastName: string; email: string; company: string | null; note: string | null; newsletter: boolean; active: boolean };
}) {
  const router = useRouter();
  const [f, setF] = useState({ ...customer, company: customer.company || "", note: customer.note || "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const input = "w-full rounded-lg border border-slate-300 px-2.5 py-1.5";
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await post(csrfToken, { action: "update", customerId: customer.id, ...f, company: f.company || null, note: f.note || null });
      setMsg("Guardado ✓");
      router.refresh();
    } catch (err) {
      setMsg(`⚠️ ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-2 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className="block text-[10px] font-bold uppercase text-slate-500">Nombre</span>
          <input className={input} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
        </label>
        <label>
          <span className="block text-[10px] font-bold uppercase text-slate-500">Apellidos</span>
          <input className={input} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} />
        </label>
      </div>
      <label className="block">
        <span className="block text-[10px] font-bold uppercase text-slate-500">Email</span>
        <input className={input} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </label>
      <label className="block">
        <span className="block text-[10px] font-bold uppercase text-slate-500">Empresa</span>
        <input className={input} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
      </label>
      <label className="block">
        <span className="block text-[10px] font-bold uppercase text-slate-500">Notas internas del cliente</span>
        <textarea className={`${input} bg-amber-50 border-amber-200`} rows={4} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Solo las ve la tienda" />
      </label>
      <div className="flex flex-wrap gap-3 text-slate-600">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.newsletter} onChange={(e) => setF({ ...f, newsletter: e.target.checked })} /> Newsletter
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Cuenta activa
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button disabled={busy} className="bg-slate-900 text-white font-bold px-4 py-1.5 rounded-lg disabled:opacity-50">Guardar</button>
        {msg && <span className="font-semibold text-slate-600">{msg}</span>}
      </div>
    </form>
  );
}

export function AdminCustomerMessage({
  csrfToken,
  customerId,
  templates,
}: {
  csrfToken: string;
  customerId: number;
  templates: Array<{ id: number; name: string }>;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function applyTemplate(id: string) {
    if (!id) return;
    try {
      const r = await post(csrfToken, { action: "render", customerId, templateId: Number(id) });
      setSubject(r.subject || "");
      setBody(r.body || "");
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return setMsg("Escribe asunto y mensaje.");
    setBusy(true);
    setMsg("");
    try {
      const r = await post(csrfToken, { action: "message", customerId, subject, body });
      setMsg(r.emailSent ? "Enviado ✓" : "Guardado, pero el email no se pudo enviar");
      setSubject("");
      setBody("");
      router.refresh();
    } catch (err) {
      setMsg(`⚠️ ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} className="space-y-2 text-xs">
      <select onChange={(e) => applyTemplate(e.target.value)} defaultValue="" className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
        <option value="">✍️ Mensaje personalizado</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Asunto" maxLength={200} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} placeholder="Mensaje…" className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
      <div className="flex items-center gap-2">
        <button disabled={busy} className="bg-purple-700 text-white font-bold px-4 py-1.5 rounded-lg disabled:opacity-50">
          {busy ? "Enviando…" : "Enviar email →"}
        </button>
        {msg && <span className="font-semibold text-slate-600">{msg}</span>}
      </div>
    </form>
  );
}
