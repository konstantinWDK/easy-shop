import React from "react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { adminUrl } from "@/lib/urls";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { AdminResendEmailButton } from "@/components/AdminResendEmailButton";

export const dynamic = "force-dynamic";

const KINDS: Record<string, string> = {
  order_confirmation: "Confirmación de pedido",
  order_state: "Cambio de estado",
  order_message: "Mensaje de pedido",
  crm_reply: "Mensajes y respuestas",
  refund: "Reembolsos",
  welcome: "Bienvenida",
  test: "Pruebas",
  other: "Otros",
};
const STATUS: Record<string, { label: string; cls: string }> = {
  SENT: { label: "Enviado", cls: "bg-emerald-50 text-emerald-700" },
  FAILED: { label: "Error", cls: "bg-red-50 text-red-700" },
  SKIPPED: { label: "No enviado", cls: "bg-slate-100 text-slate-600" },
};

export default async function EmailsPage({ searchParams }: { searchParams?: { q?: string; kind?: string; status?: string; page?: string } }) {
  const csrfToken = getOrCreateCsrfToken();
  const q = (searchParams?.q || "").trim();
  const kind = searchParams?.kind || "";
  const status = searchParams?.status || "";
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 50;
  const where: Prisma.EmailLogWhereInput = {
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ to: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const since30 = new Date(Date.now() - 30 * 86400_000);
  const [total, rows, byKind, failed30] = await Promise.all([
    prisma.emailLog.count({ where }),
    prisma.emailLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.emailLog.groupBy({ by: ["kind"], where: { createdAt: { gte: since30 } }, _count: { _all: true } }),
    prisma.emailLog.count({ where: { status: "FAILED", createdAt: { gte: since30 } } }),
  ]);
  const orderRefs = new Map(
    (await prisma.order.findMany({ where: { id: { in: rows.map((r) => r.orderId!).filter(Boolean) } }, select: { id: true, reference: true } })).map((o) => [o.id, o.reference])
  );
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ q, kind, status, ...patch });
    for (const [k, v] of Array.from(p.entries())) if (!v) p.delete(k);
    return `${adminUrl("/emails")}?${p.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Emails enviados</h2>
        <p className="text-xs text-slate-500">Todo lo que la tienda envía a los clientes: confirmaciones, cambios de estado, mensajes, reembolsos…</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.entries(KINDS).map(([k, label]) => {
          const n = byKind.find((b) => b.kind === k)?._count._all || 0;
          return (
            <Link key={k} href={qs({ kind: kind === k ? "" : k, page: "" })} className={`px-3 py-1.5 rounded-full text-xs font-bold border ${kind === k ? "bg-slate-900 text-white border-slate-900" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {label} <span className="opacity-60">{n}</span>
            </Link>
          );
        })}
        {failed30 > 0 && (
          <Link href={qs({ status: "FAILED", page: "" })} className="px-3 py-1.5 rounded-full text-xs font-bold bg-red-600 text-white">
            ⚠️ {failed30} con error (30 días)
          </Link>
        )}
      </div>

      <form method="GET" action={adminUrl("/emails")} className="flex flex-wrap gap-2">
        <input type="hidden" name="kind" value={kind} />
        <input name="q" defaultValue={q} placeholder="Email o asunto…" className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-64" />
        <select name="status" defaultValue={status} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
          <option value="">Todos</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <button className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl">Filtrar</button>
        <span className="ml-auto self-center text-[11px] text-slate-400">{total} emails</span>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {rows.length === 0 && <p className="p-10 text-center text-xs text-slate-400">No hay emails con estos filtros.</p>}
        {rows.map((e) => {
          const st = STATUS[e.status] || STATUS.SKIPPED;
          return (
            <details key={e.id} className="group">
              <summary className="flex flex-wrap items-center gap-3 px-4 py-3 cursor-pointer list-none hover:bg-slate-50 text-xs">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-800 truncate">{e.subject}</span>
                  <span className="block text-slate-500 truncate">
                    {e.customerId ? (
                      <Link href={adminUrl(`/customers/${e.customerId}`)} className="hover:underline text-brand-700">
                        {e.to}
                      </Link>
                    ) : (
                      e.to
                    )}
                    {" · "}
                    {KINDS[e.kind] || e.kind}
                    {e.orderId && orderRefs.get(e.orderId) ? (
                      <>
                        {" · "}
                        <Link href={adminUrl(`/orders/${e.orderId}`)} className="font-mono hover:underline text-blue-700">
                          {orderRefs.get(e.orderId)}
                        </Link>
                      </>
                    ) : null}
                  </span>
                </span>
                {(e.status === "FAILED" || e.status === "SKIPPED") && (
                  <AdminResendEmailButton emailLogId={e.id} csrfToken={csrfToken} />
                )}
                <span className="text-[11px] text-slate-400">{new Date(e.createdAt).toLocaleString("es-ES")}</span>
              </summary>
              <div className="px-4 pb-4 text-xs">
                <pre className="whitespace-pre-wrap font-sans text-slate-700 bg-slate-50 rounded-lg p-3">{e.bodyText || "(sin texto)"}</pre>
                {e.error && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-red-600">Error: {e.error}</p>
                    <AdminResendEmailButton emailLogId={e.id} csrfToken={csrfToken} />
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs">
          <span>
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && <Link href={qs({ page: String(page - 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">← Anterior</Link>}
            {page < totalPages && <Link href={qs({ page: String(page + 1) })} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">Siguiente →</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
