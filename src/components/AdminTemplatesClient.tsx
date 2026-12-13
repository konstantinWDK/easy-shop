"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface StateRow {
  id: number;
  legacyId: number | null;
  name: string;
  color: string;
  sendEmail: boolean;
  emailSubject: string;
  emailBody: string;
  paid: boolean;
  shipped: boolean;
  delivered: boolean;
  hidden: boolean;
  orders: number;
}
interface TemplateRow {
  id: number;
  name: string;
  subject: string;
  body: string;
  active: boolean;
}

async function api(csrfToken: string, body: object) {
  const res = await fetch("/api/admin/templates", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Error");
  return data;
}

const NEW_STATE: StateRow = {
  id: 0, legacyId: null, name: "", color: "#3b82f6", sendEmail: false, emailSubject: "{shop_name}: {state_name} – pedido {order_name}",
  emailBody: "Hola {firstname},\n\n\n\nUn saludo,\nEl equipo de {shop_name}", paid: false, shipped: false, delivered: false, hidden: false, orders: 0,
};
const NEW_TEMPLATE: TemplateRow = { id: 0, name: "", subject: "", body: "Hola {firstname},\n\n\n\nUn saludo,\nEl equipo de {shop_name}", active: true };

export function AdminTemplatesClient({
  csrfToken,
  states,
  templates,
  variables,
}: {
  csrfToken: string;
  states: StateRow[];
  templates: TemplateRow[];
  variables: Array<{ key: string; label: string }>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"states" | "templates">("states");
  const [state, setState] = useState<StateRow | null>(states.find((s) => !s.hidden) || null);
  const [tpl, setTpl] = useState<TemplateRow | null>(templates[0] || null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ html: string; sample: string | null } | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const editing = tab === "states" ? state : tpl;
  const subject = tab === "states" ? state?.emailSubject ?? "" : tpl?.subject ?? "";
  const body = tab === "states" ? state?.emailBody ?? "" : tpl?.body ?? "";
  const setSubject = (v: string) => (tab === "states" ? state && setState({ ...state, emailSubject: v }) : tpl && setTpl({ ...tpl, subject: v }));
  const setBody = (v: string) => (tab === "states" ? state && setState({ ...state, emailBody: v }) : tpl && setTpl({ ...tpl, body: v }));

  function insertVar(key: string) {
    const el = bodyRef.current;
    const token = `{${key}}`;
    if (!el) return setBody(body + token);
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setMsg("");
    try {
      const m = await fn();
      if (m) setMsg(m);
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      if (tab === "states" && state) {
        const r = await api(csrfToken, { action: "save_state", ...state, id: state.id || undefined });
        setState({ ...state, id: r.id });
      } else if (tpl) {
        const r = await api(csrfToken, { action: "save_template", ...tpl, id: tpl.id || undefined });
        setTpl({ ...tpl, id: r.id });
      }
      router.refresh();
      return "Guardado ✓";
    });

  const remove = () =>
    run(async () => {
      if (!editing?.id || !window.confirm("¿Borrar definitivamente?")) return;
      await api(csrfToken, { action: tab === "states" ? "delete_state" : "delete_template", id: editing.id });
      tab === "states" ? setState(null) : setTpl(null);
      router.refresh();
      return "Borrado ✓";
    });

  const doPreview = (send = false) =>
    run(async () => {
      const r = await api(csrfToken, { action: "preview", subject, body, send });
      if (send) return r.ok ? `Prueba enviada a ${r.sentTo} ✓` : `⚠️ ${r.error || "No se pudo enviar"}`;
      setPreview({ html: r.html, sample: r.sampleOrder });
    });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["states", "templates"] as const).map((t) => (
          <button
            key={t}
            onClick={() => {
              setTab(t);
              setPreview(null);
              setMsg("");
            }}
            className={`px-4 py-1.5 rounded-full text-xs font-bold border ${tab === t ? "bg-slate-900 text-white border-slate-900" : "border-slate-200 text-slate-600"}`}
          >
            {t === "states" ? `Estados de pedido (${states.length})` : `Plantillas de mensaje (${templates.length})`}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100">
            {tab === "states"
              ? states.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setState(s);
                      setPreview(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 text-xs flex items-center gap-2 hover:bg-slate-50 ${state?.id === s.id ? "bg-purple-50" : ""} ${s.hidden ? "opacity-50" : ""}`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                    <span className="flex-1 min-w-0 truncate font-semibold">{s.name}</span>
                    {s.sendEmail && <span title="Envía email">✉️</span>}
                    <span className="text-[10px] text-slate-400">{s.orders}</span>
                  </button>
                ))
              : templates.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setTpl(t);
                      setPreview(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 text-xs hover:bg-slate-50 ${tpl?.id === t.id ? "bg-purple-50" : ""} ${t.active ? "" : "opacity-50"}`}
                  >
                    <span className="font-semibold">{t.name}</span>
                  </button>
                ))}
          </div>
          <button
            onClick={() => {
              tab === "states" ? setState({ ...NEW_STATE }) : setTpl({ ...NEW_TEMPLATE });
              setPreview(null);
            }}
            className="w-full border-t border-slate-200 px-3 py-2.5 text-xs font-bold text-purple-700 hover:bg-purple-50"
          >
            + {tab === "states" ? "Nuevo estado" : "Nueva plantilla"}
          </button>
        </div>

        {editing ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 min-w-[200px]">
                <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nombre</span>
                <input
                  value={editing.name}
                  onChange={(e) => (tab === "states" ? setState({ ...state!, name: e.target.value }) : setTpl({ ...tpl!, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </label>
              {tab === "states" && state && (
                <label>
                  <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Color</span>
                  <input type="color" value={state.color} onChange={(e) => setState({ ...state, color: e.target.value })} className="h-9 w-14 rounded border border-slate-300" />
                </label>
              )}
            </div>

            {tab === "states" && state ? (
              <div className="flex flex-wrap gap-4 text-slate-700">
                {([
                  ["sendEmail", "✉️ Enviar email al cliente"],
                  ["paid", "Pagado"],
                  ["shipped", "Enviado"],
                  ["delivered", "Entregado"],
                  ["hidden", "Ocultar en el desplegable"],
                ] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={state[k]} onChange={(e) => setState({ ...state, [k]: e.target.checked })} />
                    {label}
                  </label>
                ))}
                {state.legacyId && <span className="text-slate-400">PrestaShop #{state.legacyId} · {state.orders} pedidos</span>}
              </div>
            ) : (
              tpl && (
                <label className="flex items-center gap-1.5 text-slate-700">
                  <input type="checkbox" checked={tpl.active} onChange={(e) => setTpl({ ...tpl, active: e.target.checked })} />
                  Activa (aparece al escribir desde un pedido)
                </label>
              )
            )}

            <label className="block">
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Asunto del email</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <div>
              <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Texto (separa párrafos con una línea en blanco)</span>
              <textarea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} rows={14} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono leading-relaxed" />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {variables.map((v) => (
                  <button key={v.key} type="button" onClick={() => insertVar(v.key)} title={v.label} className="px-2 py-1 rounded-md bg-slate-100 hover:bg-purple-100 font-mono text-[11px]">
                    {`{${v.key}}`}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Si una variable queda vacía (por ejemplo, sin número de seguimiento), esa línea no se envía.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={save} disabled={busy || !editing.name.trim()} className="bg-slate-900 text-white font-bold px-4 py-2 rounded-xl disabled:opacity-50">
                Guardar
              </button>
              <button onClick={() => doPreview(false)} disabled={busy} className="border border-slate-300 font-bold px-4 py-2 rounded-xl">
                Vista previa
              </button>
              <button onClick={() => doPreview(true)} disabled={busy} className="border border-slate-300 font-bold px-4 py-2 rounded-xl">
                Enviarme una prueba
              </button>
              {editing.id > 0 && (
                <button onClick={remove} disabled={busy} className="ml-auto text-red-600 font-bold px-3 py-2">
                  Borrar
                </button>
              )}
              {msg && <span className="font-semibold text-slate-600">{msg}</span>}
            </div>

            {preview && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <p className="px-3 py-1.5 bg-slate-50 text-[11px] text-slate-500">
                  Vista previa con el pedido {preview.sample || "de ejemplo"}
                </p>
                <iframe title="Vista previa" sandbox="" srcDoc={preview.html} className="w-full h-[520px] bg-white" />
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">Elige un elemento de la lista.</div>
        )}
      </div>
    </div>
  );
}
