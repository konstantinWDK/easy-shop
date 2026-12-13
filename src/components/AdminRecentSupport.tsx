import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { unansweredWhere } from "@/lib/support";
import { adminUrl } from "@/lib/urls";

/** Bloque del panel principal: últimos mensajes de clientes (web y email). */
export async function AdminRecentSupport() {
  const threads = await prisma.customerThread
    .findMany({
      where: { lastAuthorType: { not: null }, status: { not: "spam" } },
      orderBy: { lastMessageAt: { sort: "desc", nulls: "last" } },
      take: 8,
      include: {
        customer: { select: { firstName: true, lastName: true } },
        order: { select: { reference: true } },
        messages: {
          where: { isPrivate: false },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { body: true, authorType: true, createdAt: true },
        },
      },
    })
    .catch(() => []);
  const pending = await prisma.customerThread
    .count({ where: unansweredWhere() })
    .catch(() => 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-slate-900">
          Últimos mensajes de clientes
          {pending > 0 && (
            <span className="ml-2 text-[11px] font-black bg-red-600 text-white rounded-full px-2 py-0.5">
              {pending} sin responder
            </span>
          )}
        </h2>
        <Link href={adminUrl("/crm")} className="text-xs font-bold text-brand-600 hover:underline">
          Ver todos →
        </Link>
      </div>
      <ul className="divide-y divide-slate-100">
        {threads.map((t) => {
          const name = t.customer ? `${t.customer.firstName} ${t.customer.lastName}`.trim() : t.email;
          const last = t.messages[0];
          const waiting = t.lastAuthorType === "CUSTOMER" && t.status !== "closed";
          return (
            <li key={t.id}>
              <Link href={adminUrl(`/crm/${t.id}`)} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                <span className={`w-2 h-2 rounded-full shrink-0 ${waiting ? "bg-red-500" : "bg-slate-300"}`} />
                <span className="text-[10px] shrink-0">{t.channel === "email" ? "✉️" : "🌐"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900 truncate">
                    {name}
                    {t.order ? <span className="ml-2 font-mono text-[10px] text-blue-700">{t.order.reference}</span> : null}
                  </span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {last ? `${last.authorType === "STAFF" ? "Tú: " : ""}${last.body.replace(/\s+/g, " ").slice(0, 110)}` : t.subject}
                  </span>
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {t.lastMessageAt ? new Date(t.lastMessageAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" }) : ""}
                </span>
              </Link>
            </li>
          );
        })}
        {threads.length === 0 && <li className="px-5 py-8 text-center text-xs text-slate-400">Sin mensajes todavía.</li>}
      </ul>
    </div>
  );
}
