"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

const STATUS_CONFIG: Record<
  string,
  { label: string; short: string; badgeClass: string; dotClass: string }
> = {
  open: {
    label: "Abierta",
    short: "Abierta",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    dotClass: "bg-emerald-500",
  },
  pending2: {
    label: "Atendido / En gestión",
    short: "Atendido",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100",
    dotClass: "bg-blue-500",
  },
  pending1: {
    label: "A la espera de cliente",
    short: "A la espera",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
    dotClass: "bg-amber-500",
  },
  closed: {
    label: "Cerrada",
    short: "Cerrada",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200",
    dotClass: "bg-slate-400",
  },
  spam: {
    label: "Spam",
    short: "Spam",
    badgeClass: "bg-red-50 text-red-700 border-red-200 hover:bg-red-100",
    dotClass: "bg-red-500",
  },
};

export function SupportStatusSelect({
  threadId,
  currentStatus,
  csrfToken,
  variant = "badge",
}: {
  threadId: number;
  currentStatus: string;
  csrfToken: string;
  variant?: "badge" | "header";
}) {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function updateStatus(newStatus: string) {
    if (newStatus === status || busy) return;
    const oldStatus = status;
    setStatus(newStatus);
    setBusy(true);
    setSaved(false);

    try {
      const res = await fetch("/api/admin/crm/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, threadId, status: newStatus }),
      });
      if (!res.ok) {
        setStatus(oldStatus);
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
        router.refresh();
      }
    } catch {
      setStatus(oldStatus);
    } finally {
      setBusy(false);
    }
  }

  const currentCfg = STATUS_CONFIG[status] || STATUS_CONFIG.open;

  if (variant === "header") {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-400 mr-1">Estado:</span>
        {(Object.keys(STATUS_CONFIG) as Array<keyof typeof STATUS_CONFIG>).map((key) => {
          const cfg = STATUS_CONFIG[key];
          const active = status === key;
          return (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => updateStatus(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition ${
                active
                  ? `${cfg.badgeClass} ring-2 ring-offset-1 ring-purple-600 shadow-sm font-extrabold`
                  : "bg-white/80 hover:bg-slate-100 text-slate-600 border-slate-200 opacity-70 hover:opacity-100"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${cfg.dotClass}`} />
              {cfg.label}
            </button>
          );
        })}
        {busy && <span className="text-[10px] text-purple-600 animate-pulse font-bold ml-1">Guardando...</span>}
        {saved && <span className="text-[10px] text-emerald-600 font-bold ml-1">✓ Guardado</span>}
      </div>
    );
  }

  return (
    <div
      className="relative inline-flex items-center"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${currentCfg.badgeClass} ${
          busy ? "opacity-50" : ""
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${currentCfg.dotClass}`} />
        <span>{currentCfg.short}</span>
        <svg
          className="w-3 h-3 opacity-60 ml-0.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      <select
        value={status}
        disabled={busy}
        onChange={(e) => updateStatus(e.target.value)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-xs"
        title="Cambiar estado de la conversación"
      >
        <option value="open">🟢 Abierta</option>
        <option value="pending2">🔵 Atendido / En gestión</option>
        <option value="pending1">🟡 A la espera de cliente</option>
        <option value="closed">⚪ Cerrada</option>
        <option value="spam">🔴 Spam</option>
      </select>
    </div>
  );
}
