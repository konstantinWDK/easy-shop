import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { adminUrl } from "@/lib/urls";
import { SUPPORT_STATUS } from "@/lib/support";
import { AdminCustomerEdit, AdminCustomerMessage } from "@/components/AdminCustomerClient";

export const dynamic = "force-dynamic";

const eur = (v: unknown) => `${Number(v || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const date = (d: Date | null | undefined) => (d ? new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }) : "—");

const EMAIL_KIND: Record<string, string> = {
  order_confirmation: "Confirmación de pedido",
  order_state: "Cambio de estado",
  order_message: "Mensaje de pedido",
  crm_reply: "Mensaje / respuesta",
  refund: "Reembolso",
  welcome: "Bienvenida",
  test: "Prueba",
  other: "Otro",
};

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">{title}</h3>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export default async function CustomerDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) notFound();
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      addresses: { where: { deleted: false }, orderBy: { createdAt: "desc" } },
      orders: {
        orderBy: { createdAt: "desc" },
        include: {
          state: { select: { name: true, color: true } },
          history: {
            orderBy: { createdAt: "desc" },
            include: { state: { select: { name: true, color: true } } },
          },
        },
      },
      threads: {
        orderBy: { lastMessageAt: { sort: "desc", nulls: "last" } },
        include: {
          order: { select: { reference: true } },
          messages: { where: { isPrivate: false }, orderBy: { createdAt: "desc" }, take: 1, select: { body: true, authorType: true } },
          _count: { select: { messages: true } },
        },
      },
    },
  });
  if (!customer) notFound();

  const [emails, couponUses, templates] = await Promise.all([
    prisma.emailLog.findMany({
      where: { OR: [{ customerId: customer.id }, { to: customer.email }] },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.orderCartRule.findMany({
      where: { OR: [{ customerEmail: customer.email }, { order: { customerId: customer.id } }] },
      include: { order: { select: { id: true, reference: true, createdAt: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.messageTemplate.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
  ]);

  const csrfToken = getOrCreateCsrfToken();
  const realOrders = customer.orders.filter((o) => o.valid && !o.testMode);
  const spent = realOrders.reduce((a, o) => a + Number(o.totalPaidTaxIncl), 0);
  const name = `${customer.firstName} ${customer.lastName}`.trim() || customer.email;
  const kpis = [
    { label: "Pedidos", value: customer.orders.length },
    { label: "Total gastado", value: eur(spent) },
    { label: "Ticket medio", value: realOrders.length ? eur(spent / realOrders.length) : "—" },
    { label: "Último pedido", value: date(customer.orders[0]?.createdAt) },
    { label: "Conversaciones", value: customer.threads.filter((t) => t.status !== "spam").length },
    { label: "Emails enviados", value: emails.length },
  ];

  return (
    <div className="space-y-5 max-w-7xl">
      <Link href={adminUrl("/customers")} className="text-xs font-bold text-slate-600 hover:text-slate-900">
        ← Clientes
      </Link>

      <div className="bg-gradient-to-r from-slate-900 to-purple-900 text-white rounded-3xl p-6 flex flex-wrap items-center gap-5">
        <div className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center text-2xl font-black">
          {name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black truncate">{name}</h2>
          <p className="text-sm text-purple-100">
            <a href={`mailto:${customer.email}`} className="hover:underline">
              {customer.email}
            </a>
            {customer.company ? ` · ${customer.company}` : ""}
          </p>
          <p className="text-[11px] text-purple-200 mt-1">
            {customer.isGuest ? "Invitado" : "Cuenta registrada"} · cliente desde {date(customer.createdAt)}
            {customer.legacyId ? ` · PrestaShop #${customer.legacyId}` : ""}
            {!customer.active ? " · ⚠️ cuenta desactivada" : ""}
            {customer.newsletter ? " · 📰 newsletter" : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className="text-lg font-black text-slate-900 mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      {customer.note && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 whitespace-pre-wrap">
          <strong>📝 Nota interna:</strong> {customer.note}
        </div>
      )}

      <div className="grid xl:grid-cols-[1fr_360px] gap-5">
        <div className="space-y-5">
          <Card title={`Pedidos (${customer.orders.length})`}>
            {customer.orders.length === 0 ? (
              <p className="text-xs text-slate-400">Sin pedidos.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase text-slate-400 text-left">
                  <tr>
                    <th className="pb-2">Referencia</th>
                    <th className="pb-2">Fecha</th>
                    <th className="pb-2">Estado</th>
                    <th className="pb-2">Pago</th>
                    <th className="pb-2 text-right">Total</th>
                    <th className="pb-2 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customer.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5">
                        <Link href={adminUrl(`/orders/${o.id}`)} className="font-mono font-bold text-brand-700 hover:underline">
                          {o.reference}
                        </Link>
                        {o.testMode && <span className="ml-1 text-[9px] font-black bg-amber-300 px-1 rounded">PRUEBA</span>}
                      </td>
                      <td className="py-2.5 text-slate-500">{date(o.createdAt)}</td>
                      <td className="py-2.5">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: o.state?.color || "#94a3b8" }} />
                          {o.state?.name || "—"}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-500">{o.paymentMethod}</td>
                      <td className="py-2.5 text-right font-bold">{eur(o.totalPaidTaxIncl)}</td>
                      <td className="py-2.5 text-right">
                        <Link
                          href={adminUrl(`/orders/${o.id}`)}
                          className="inline-flex items-center rounded-lg bg-slate-100 hover:bg-brand-600 text-slate-700 hover:text-white px-2.5 py-1 text-[11px] font-bold transition"
                        >
                          Ver pedido →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Historial de estados de pedidos">
            {customer.orders.every((o) => o.history.length === 0) ? (
              <p className="text-xs text-slate-400">Sin movimientos registrados.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {customer.orders.flatMap((o) =>
                  o.history.map((h) => ({
                    id: h.id,
                    orderId: o.id,
                    reference: o.reference,
                    stateName: h.state?.name || "Estado",
                    stateColor: h.state?.color || "#94a3b8",
                    note: h.note,
                    createdAt: h.createdAt,
                  }))
                )
                  .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                  .slice(0, 30)
                  .map((h) => (
                    <div key={h.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={adminUrl(`/orders/${h.orderId}`)}
                            className="font-mono font-bold text-brand-700 hover:underline"
                          >
                            {h.reference}
                          </Link>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: h.stateColor }} />
                            {h.stateName}
                          </span>
                        </div>
                        {h.note && <p className="text-slate-500">{h.note}</p>}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{date(h.createdAt)}</span>
                    </div>
                  ))}
              </div>
            )}
          </Card>

          <Card title={`Conversaciones (${customer.threads.length})`}>
            {customer.threads.length === 0 ? (
              <p className="text-xs text-slate-400">Sin conversaciones.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {customer.threads.map((t) => {
                  const st = SUPPORT_STATUS[t.status] || { label: t.status, className: "bg-slate-100" };
                  const last = t.messages[0];
                  return (
                    <li key={t.id}>
                      <Link href={adminUrl(`/crm/${t.id}`)} className="flex items-center gap-3 py-2.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg">
                        <span>{t.channel === "email" ? "✉️" : "🌐"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-slate-800 truncate">
                            {t.subject || (t.order ? `Pedido ${t.order.reference}` : "Consulta")}
                          </span>
                          <span className="block text-slate-500 truncate">
                            {last ? `${last.authorType === "STAFF" ? "Tú: " : ""}${last.body.replace(/\s+/g, " ").slice(0, 120)}` : "—"}
                          </span>
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.className}`}>{st.label}</span>
                        <span className="text-[10px] text-slate-400 w-20 text-right">{date(t.lastMessageAt)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card
            title={`Emails enviados (${emails.length})`}
            right={
              <Link href={`${adminUrl("/emails")}?q=${encodeURIComponent(customer.email)}`} className="text-[11px] font-bold text-brand-600 hover:underline">
                Ver todos →
              </Link>
            }
          >
            {emails.length === 0 ? (
              <p className="text-xs text-slate-400">Todavía no se le ha enviado nada desde la tienda nueva.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {emails.map((e) => (
                  <li key={e.id}>
                    <details className="py-2">
                      <summary className="flex items-center gap-3 cursor-pointer list-none">
                        <span className={`w-2 h-2 rounded-full ${e.status === "SENT" ? "bg-emerald-500" : e.status === "FAILED" ? "bg-red-500" : "bg-slate-300"}`} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{e.subject}</span>
                        <span className="text-[10px] text-slate-500">{EMAIL_KIND[e.kind] || e.kind}</span>
                        <span className="text-[10px] text-slate-400 w-28 text-right">{new Date(e.createdAt).toLocaleString("es-ES")}</span>
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-600 bg-slate-50 rounded-lg p-3">{e.bodyText || "(sin texto)"}</pre>
                      {e.error && <p className="mt-1 text-red-600">Error: {e.error}</p>}
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Escribir al cliente">
            <AdminCustomerMessage csrfToken={csrfToken} customerId={customer.id} templates={templates} />
          </Card>
          <Card title="Datos">
            <AdminCustomerEdit
              csrfToken={csrfToken}
              customer={{
                id: customer.id,
                firstName: customer.firstName,
                lastName: customer.lastName,
                email: customer.email,
                company: customer.company,
                note: customer.note,
                newsletter: customer.newsletter,
                active: customer.active,
              }}
            />
          </Card>
          <Card title={`Direcciones (${customer.addresses.length})`}>
            {customer.addresses.length === 0 ? (
              <p className="text-xs text-slate-400">Sin direcciones.</p>
            ) : (
              <ul className="space-y-3 text-xs">
                {customer.addresses.map((a) => (
                  <li key={a.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <p className="font-bold text-slate-800">
                      {a.alias} · {a.firstName} {a.lastName}
                    </p>
                    <p className="text-slate-600">
                      {a.address1}
                      {a.address2 ? `, ${a.address2}` : ""}
                    </p>
                    <p className="text-slate-600">
                      {a.postcode} {a.city}
                      {a.stateName ? ` (${a.stateName})` : ""} · {a.countryName}
                    </p>
                    {(a.phone || a.phoneMobile) && <p className="text-slate-500">📞 {[a.phone, a.phoneMobile].filter(Boolean).join(" / ")}</p>}
                    {a.dni && <p className="text-slate-500">DNI/NIF: {a.dni}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={`Cupones usados (${couponUses.length})`}>
            {couponUses.length === 0 ? (
              <p className="text-xs text-slate-400">Ninguno.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {couponUses.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span className="font-mono font-bold">{c.code}</span>
                    <Link href={adminUrl(`/orders/${c.order.id}`)} className="text-brand-600 hover:underline">
                      {c.order.reference}
                    </Link>
                    <span className="text-slate-500">-{eur(c.valueTaxIncl)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
