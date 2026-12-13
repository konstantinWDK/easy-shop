import React from "react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { adminUrl } from "@/lib/urls";
import { SUPPORT_PENDING_DAYS, SUPPORT_STATUS, unansweredWhere } from "@/lib/support";
import { SupportFetchMailButton } from "@/components/SupportFetchMailButton";
import { SupportBulkBar } from "@/components/SupportSpamActions";
import { SupportStatusSelect } from "@/components/SupportStatusSelect";

export const dynamic = "force-dynamic";

type Search = {
  q?: string;
  status?: string;
  channel?: string;
  view?: string;
  range?: string;
  page?: string;
};

const RANGES: Record<string, { label: string; days: number | null }> = {
  "7": { label: "7 días", days: 7 },
  "30": { label: "30 días", days: 30 },
  "90": { label: "90 días", days: 90 },
  "365": { label: "1 año", days: 365 },
  all: { label: "Todo", days: null },
};

function timeAgo(d: Date | null): string {
  if (!d) return "—";
  const s = Math.round((Date.now() - +new Date(d)) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "2-digit" });
}

function preview(body: string): string {
  return body.replace(/\s+/g, " ").trim().slice(0, 140);
}

export default async function SupportPage({ searchParams }: { searchParams?: Search }) {
  const q = (searchParams?.q || "").trim();
  const status = searchParams?.status || "";
  const channel = searchParams?.channel || "";
  const view = searchParams?.view || (status ? "" : "pending");
  const range = searchParams?.range && RANGES[searchParams.range] ? searchParams.range : "90";
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 30;
  const csrfToken = getOrCreateCsrfToken();

  const days = RANGES[range].days;
  const since = days ? new Date(Date.now() - days * 86400_000) : null;
  const unanswered = unansweredWhere();
  const recent = new Date(Date.now() - SUPPORT_PENDING_DAYS * 86400_000);

  const and: Prisma.CustomerThreadWhereInput[] = [];
  if (since) and.push({ lastMessageAt: { gte: since } });

  if (view === "spam") and.push({ status: "spam" });
  else if (view === "open") and.push({ status: "open" });
  else if (view === "pending2") and.push({ status: "pending2" });
  else if (view === "pending1") and.push({ status: "pending1" });
  else if (view === "closed") and.push({ status: "closed" });
  else if (status) and.push({ status });
  else and.push({ status: { not: "spam" } });

  if (channel) and.push({ channel });
  if (view === "pending") and.push(unanswered);
  if (view === "unread") and.push({ messages: { some: { authorType: "CUSTOMER", isRead: false } } });

  if (q) {
    and.push({
      OR: [
        { email: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
        { customer: { firstName: { contains: q, mode: "insensitive" } } },
        { customer: { lastName: { contains: q, mode: "insensitive" } } },
        { order: { reference: { contains: q, mode: "insensitive" } } },
        { messages: { some: { body: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  const where: Prisma.CustomerThreadWhereInput = and.length ? { AND: and } : {};

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const last30 = new Date(Date.now() - 30 * 86400_000);

  const [total, threads, kpiPending, kpiToday, kpiOpen, kpiPending2, kpiPending1, byChannel] = await Promise.all([
    prisma.customerThread.count({ where }),
    prisma.customerThread.findMany({
      where,
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        customer: { select: { firstName: true, lastName: true } },
        order: { select: { id: true, reference: true } },
        messages: {
          where: { isPrivate: false },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { body: true, authorType: true, createdAt: true },
        },
        _count: { select: { messages: { where: { authorType: "CUSTOMER", isRead: false } } } },
      },
    }),
    prisma.customerThread.count({ where: unanswered }),
    prisma.customerThread.count({ where: { lastAuthorType: "CUSTOMER", lastMessageAt: { gte: today }, status: { not: "spam" } } }),
    prisma.customerThread.count({ where: { status: "open", lastMessageAt: { gte: recent } } }),
    prisma.customerThread.count({ where: { status: "pending2", lastMessageAt: { gte: recent } } }),
    prisma.customerThread.count({ where: { status: "pending1", lastMessageAt: { gte: recent } } }),
    prisma.customerThread.groupBy({
      by: ["channel"],
      where: { lastMessageAt: { gte: last30 }, status: { not: "spam" } },
      _count: { _all: true },
    }),
  ]);

  const channelCount = Object.fromEntries(byChannel.map((c) => [c.channel, c._count._all]));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const params = (patch: Partial<Search>) => {
    const p = new URLSearchParams();
    const merged = { q, status, channel, view, range, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    return `${adminUrl("/crm")}?${p.toString()}`;
  };

  const kpis = [
    { label: `Sin responder (${SUPPORT_PENDING_DAYS} d)`, value: kpiPending, tone: "bg-red-600", href: params({ view: "pending", status: "", range: "90", page: "" }) },
    { label: "Abiertas", value: kpiOpen, tone: "bg-emerald-600", href: params({ view: "open", status: "", range: "90", page: "" }) },
    { label: "Atendidas / En gestión", value: kpiPending2, tone: "bg-blue-600", href: params({ view: "pending2", status: "", range: "90", page: "" }) },
    { label: "A la espera cliente", value: kpiPending1, tone: "bg-amber-600", href: params({ view: "pending1", status: "", range: "90", page: "" }) },
  ];

  const tabs = [
    { key: "pending", label: "Sin responder", count: kpiPending },
    { key: "open", label: "Abiertas", count: kpiOpen },
    { key: "pending2", label: "Atendidas", count: kpiPending2 },
    { key: "pending1", label: "A la espera", count: kpiPending1 },
    { key: "closed", label: "Cerradas" },
    { key: "all", label: "Todas" },
    { key: "spam", label: "🚫 Spam" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Centro de Atención al Cliente (CRM)</h2>
          <p className="text-xs text-slate-500">
            Gestión de mensajes web y correos. Control de estados para marcar mensajes atendidos, en gestión o resueltos.
          </p>
        </div>
        <SupportFetchMailButton csrfToken={csrfToken} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className={`${k.tone} text-white p-4 rounded-2xl shadow-sm hover:opacity-95 transition`}>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-90">{k.label}</p>
            <p className="text-2xl font-black mt-1">{k.value}</p>
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={params({ view: t.key, status: "", page: "" })}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                view === t.key ? "bg-slate-900 text-white border-slate-900" : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>{t.label}</span>
              {typeof t.count === "number" && t.count > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${view === t.key ? "bg-white/25 text-white" : "bg-slate-100 text-slate-700"}`}>
                  {t.count}
                </span>
              )}
            </Link>
          ))}
        </div>

        <form method="GET" action={adminUrl("/crm")} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Nombre, email, pedido, asunto o texto…"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-64"
          />
          <select name="channel" defaultValue={channel} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
            <option value="">Web y email</option>
            <option value="web">🌐 Web</option>
            <option value="email">✉️ Email</option>
          </select>
          <select name="status" defaultValue={status} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
            <option value="">Todos los estados</option>
            {Object.entries(SUPPORT_STATUS)
              .filter(([k]) => k !== "spam")
              .map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <select name="range" defaultValue={range} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
            {Object.entries(RANGES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <button type="submit" className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl">
            Filtrar
          </button>
          {(q || status || channel || range !== "90" || (view && view !== "pending")) && (
            <Link href={params({ q: "", status: "", channel: "", range: "90", view: "pending", page: "" })} className="text-xs font-semibold text-brand-600 hover:underline">
              Limpiar ✕
            </Link>
          )}
          <span className="ml-auto text-[11px] text-slate-400">{total} conversaciones</span>
        </form>
      </div>

      <SupportBulkBar csrfToken={csrfToken} spamView={view === "spam"} />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {threads.length === 0 && (
          <p className="p-10 text-center text-sm text-slate-400">
            {view === "pending"
              ? "🎉 No hay mensajes pendientes de responder."
              : view === "spam"
              ? "No hay nada en spam."
              : "No hay conversaciones con estos filtros."}
          </p>
        )}
        {threads.map((t) => {
          const name = t.customer ? `${t.customer.firstName} ${t.customer.lastName}`.trim() : "";
          const last = t.messages[0];
          const unread = t._count.messages;
          const waiting = t.lastAuthorType === "CUSTOMER" && t.status !== "closed";
          return (
            <div
              key={t.id}
              className={`flex items-start transition ${
                unread > 0
                  ? "bg-purple-100/80 hover:bg-purple-100 border-l-4 border-l-purple-600"
                  : "bg-white hover:bg-slate-50/70"
              }`}
            >
              <label className="pl-4 pt-5 cursor-pointer" aria-label="Seleccionar conversación">
                <input type="checkbox" name="thread-select" value={t.id} />
              </label>
              <Link
                href={adminUrl(`/crm/${t.id}`)}
                className="flex flex-1 min-w-0 gap-3 p-4 transition"
              >
                <div
                  className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-black text-white ${
                    t.channel === "email" ? "bg-sky-600" : "bg-purple-700"
                  }`}
                  title={t.channel === "email" ? "Email" : "Web"}
                >
                  {(name || t.email).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`text-sm truncate ${unread > 0 ? "font-black text-slate-900" : "font-semibold text-slate-700"}`}>
                      {name || t.email}
                    </span>
                    {name && <span className="text-[11px] text-slate-400 truncate">{t.email}</span>}
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                      {t.channel === "email" ? "✉️ Email" : "🌐 Web"}
                    </span>
                    {t.order && (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                        {t.order.reference}
                      </span>
                    )}
                    <SupportStatusSelect
                      threadId={t.id}
                      currentStatus={t.status}
                      csrfToken={csrfToken}
                      variant="badge"
                    />
                  </div>
                  {t.subject && (
                    <p className={`text-xs truncate mt-1 ${unread > 0 ? "font-bold text-slate-800" : "font-medium text-slate-600"}`}>
                      {t.subject}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {last ? (
                      <>
                        <span className="font-semibold text-slate-600">{last.authorType === "STAFF" ? "Tú: " : "Cliente: "}</span>
                        {preview(last.body)}
                      </>
                    ) : (
                      "Sin mensajes"
                    )}
                  </p>
                </div>
                <div className="shrink-0 text-right flex flex-col items-end gap-1">
                  <p className={`text-[11px] ${waiting ? "font-bold text-red-600" : "text-slate-400"}`}>{timeAgo(t.lastMessageAt)}</p>
                  {unread > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-purple-700 text-white">
                      {unread} nuevo{unread > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </Link>
              {t.order && (
                <div className="pr-4 pt-4 shrink-0">
                  <Link
                    href={adminUrl(`/orders/${t.order.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-purple-700 text-white font-mono font-bold text-[10px] px-2.5 py-1.5 transition whitespace-nowrap"
                  >
                    Pedido {t.order.reference} →
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs">
          <span>
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={params({ page: String(page - 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">
                ← Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link href={params({ page: String(page + 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">
                Siguiente →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
