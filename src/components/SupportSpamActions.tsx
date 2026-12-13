"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

async function callSpam(csrfToken: string, threadIds: number[], action: "spam" | "not_spam") {
  const res = await fetch("/api/admin/support/spam", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, threadIds, action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "No se pudo completar.");
  return data as { updated: number; movedMails?: number; mailError?: string | null };
}

async function callStatus(csrfToken: string, threadIds: number[], status: string) {
  const res = await fetch("/api/admin/crm/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, threadIds, status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "No se pudo cambiar el estado.");
  return data as { ok: boolean; updated: number; status: string };
}

function summary(d: { updated: number; movedMails?: number; mailError?: string | null }, action: "spam" | "not_spam") {
  if (action === "not_spam") return `${d.updated} recuperada(s) ✓`;
  return `${d.updated} marcada(s) como spam · ${d.movedMails ?? 0} correo(s) movido(s) a Spam${d.mailError ? ` (buzón: ${d.mailError})` : ""}`;
}

/** Barra de acciones en lote del listado: usa las casillas name="thread-select". */
export function SupportBulkBar({ csrfToken, spamView }: { csrfToken: string; spamView: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const selected = () =>
    Array.from(document.querySelectorAll<HTMLInputElement>('input[name="thread-select"]:checked')).map((i) => Number(i.value));

  async function runStatus(status: string, label: string) {
    const ids = selected();
    if (!ids.length) {
      setMsg("Marca alguna conversación primero.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const res = await callStatus(csrfToken, ids, status);
      setMsg(`${res.updated} marcada(s) como ${label} ✓`);
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runSpam(action: "spam" | "not_spam") {
    const ids = selected();
    if (!ids.length) {
      setMsg("Marca alguna conversación primero.");
      return;
    }
    if (
      action === "spam" &&
      !window.confirm(
        `¿Marcar ${ids.length} conversación(es) como spam?\n\nSe ocultan del panel (podrás recuperarlas en la pestaña Spam), se bloquea el remitente y sus correos se mueven a la carpeta Spam del buzón (no se borran).`
      )
    )
      return;
    setBusy(true);
    setMsg("");
    try {
      setMsg(summary(await callSpam(csrfToken, ids, action), action));
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
      <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer mr-2">
        <input
          type="checkbox"
          onChange={(e) =>
            document
              .querySelectorAll<HTMLInputElement>('input[name="thread-select"]')
              .forEach((i) => (i.checked = e.target.checked))
          }
        />
        Seleccionar todo
      </label>

      {spamView ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => runSpam("not_spam")}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50"
        >
          No es spam
        </button>
      ) : (
        <>
          <span className="text-slate-400 font-bold text-[11px] mr-0.5">Marcar como:</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => runStatus("pending2", "Atendida")}
            className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-[11px] disabled:opacity-50 transition"
          >
            🔵 Atendida
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runStatus("pending1", "A la espera")}
            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 font-bold text-[11px] disabled:opacity-50 transition"
          >
            🟡 A la espera
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runStatus("closed", "Cerrada")}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-bold text-[11px] disabled:opacity-50 transition"
          >
            ⚪ Cerrada
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runStatus("open", "Abierta")}
            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] disabled:opacity-50 transition"
          >
            🟢 Abierta
          </button>

          <span className="text-slate-300">|</span>

          <button
            type="button"
            disabled={busy}
            onClick={() => runSpam("spam")}
            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px] disabled:opacity-50 transition"
          >
            🚫 Spam
          </button>
        </>
      )}

      {msg && <span className="font-semibold text-slate-700 ml-2 animate-fadeIn">{msg}</span>}
    </div>
  );
}

/** Botón dentro de una conversación. */
export function SupportSpamButton({ csrfToken, threadId, isSpam }: { csrfToken: string; threadId: number; isSpam: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function run() {
    const action = isSpam ? "not_spam" : "spam";
    if (action === "spam" && !window.confirm("¿Marcar como spam? Se bloquea el remitente y sus correos van a la carpeta Spam (no se borran).")) return;
    setBusy(true);
    try {
      setMsg(summary(await callSpam(csrfToken, [threadId], action), action));
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={run}
        className={`px-3 py-1 rounded-full text-[11px] font-bold disabled:opacity-50 ${isSpam ? "bg-emerald-500 text-white" : "bg-white/15 hover:bg-red-600 text-white"}`}
      >
        {isSpam ? "No es spam" : "🚫 Spam"}
      </button>
      {msg && <span className="text-[11px] text-purple-100">{msg}</span>}
    </span>
  );
}
