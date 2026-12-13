import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { maskEmail } from "@/lib/security";
import { adminUrl } from "@/lib/urls";
import { OrderLiveTracking } from "@/components/OrderLiveTracking";

export const dynamic = "force-dynamic";

/** Estados que cierran el pedido sin envío: cancelado, error de pago. */
const CLOSED_WITHOUT_SHIPPING = new Set([6, 8]);
/** Estados de reembolso (total o parcial). */
const REFUNDED_STATES = new Set([7, 17, 26]);

/** Color de fila: verdecito claro = pendiente/nuevo sin enviar, blanco = enviado/entregado, rojo = reembolsado, gris = cerrado sin envío. */
function rowTone(state: { shipped: boolean; delivered: boolean; legacyId: number | null } | null): string {
  if (state?.legacyId && REFUNDED_STATES.has(state.legacyId)) return "bg-red-50 hover:bg-red-100/70";
  if (state && (state.shipped || state.delivered)) return "bg-white hover:bg-slate-50";
  if (state?.legacyId && CLOSED_WITHOUT_SHIPPING.has(state.legacyId)) return "bg-slate-100 hover:bg-slate-200/70";
  return "bg-emerald-50 hover:bg-emerald-100/80";
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams?: { q?: string; status?: string; page?: string };
}) {
  const q = (searchParams?.q || "").trim();
  const statusParam = (searchParams?.status || "").trim();
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 25;

  const where: Record<string, unknown> = {};
  if (statusParam) {
    where.stateId = Number(statusParam) || undefined;
  }
  if (q) {
    where.OR = [
      { reference: { contains: q, mode: "insensitive" } },
      { customer: { firstName: { contains: q, mode: "insensitive" } } },
      { customer: { lastName: { contains: q, mode: "insensitive" } } },
      { customer: { email: { contains: q, mode: "insensitive" } } },
    ];
  }

  let total = 0;
  let revenue = 0;
  let states: Array<{ id: number; name: string; color: string }> = [];
  let stateCounts: Array<{ stateId: number | null; count: number }> = [];
  let orders: Array<{
    id: number;
    legacyId: number | null;
    reference: string;
    testMode: boolean;
    paymentMethod: string;
    shippingNumber: string | null;
    supplierOrderId: string | null;
    supplierCarrier: string | null;
    supplierTrackingNumber: string | null;
    stateId: number | null;
    totalPaidTaxIncl: unknown;
    createdAt: Date;
    customer: { id: number; firstName: string; lastName: string; email: string } | null;
    deliveryAddress: { city: string; postcode: string | null } | null;
    state: { name: string; shipped: boolean; delivered: boolean; legacyId: number | null } | null;
    invoices: Array<{ id: number; number: number }>;
    _count: { items: number };
  }> = [];

  try {
    [total, states, stateCounts, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.orderState.findMany({
        where: { hidden: false },
        orderBy: { position: "asc" },
        select: { id: true, name: true, color: true },
      }),
      prisma.order
        .groupBy({ by: ["stateId"], _count: { _all: true } })
        .then((rows) => rows.map((r) => ({ stateId: r.stateId, count: r._count._all }))),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, email: true } },
          deliveryAddress: { select: { city: true, postcode: true } },
          state: { select: { name: true, shipped: true, delivered: true, legacyId: true } },
          invoices: { select: { id: true, number: true }, take: 1 },
          _count: { select: { items: true } },
        },
      }),
    ]);

    const revAgg = await prisma.order.aggregate({
      _sum: { totalPaidTaxIncl: true },
      where: { valid: true },
    });
    revenue = Number(revAgg._sum.totalPaidTaxIncl || 0);
  } catch {
    // DB not initialized
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const countByState = new Map(stateCounts.map((s) => [s.stateId, s.count]));
  const openOrders =
    (countByState.get(
      states.find((s) => s.name.toLowerCase().includes("preparación"))?.id ?? -1
    ) || 0) +
    (countByState.get(states.find((s) => s.name.toLowerCase() === "pago aceptado")?.id ?? -1) || 0);

  const kpis = [
    { label: "Pedidos totales", value: stateCounts.reduce((a, b) => a + b.count, 0), tone: "bg-slate-900 text-white" },
    { label: "Facturación histórica", value: `${revenue.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`, tone: "bg-emerald-600 text-white" },
    { label: "En preparación / aceptados", value: openOrders, tone: "bg-amber-500 text-white" },
    { label: "Estados distintos", value: states.length, tone: "bg-slate-800 text-white" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className={`${k.tone} p-5 rounded-2xl shadow-sm`}>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">{k.label}</p>
            <p className="text-2xl font-black mt-1.5">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Monitorización de Pedidos ({total})
            </h2>
            <p className="text-xs text-slate-500">
              Entra en cada pedido para cambiar su estado, enviar mensajes, añadir seguimiento y generar su factura.
            </p>
          </div>

          <form method="GET" action={adminUrl("/orders")} className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Referencia, nombre o email..."
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-56"
            />
            <select
              name="status"
              defaultValue={statusParam}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Todos los estados</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({countByState.get(s.id) || 0})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl"
            >
              Filtrar
            </button>
            {(q || statusParam) && (
              <Link
                href={adminUrl("/orders")}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Limpiar ✕
              </Link>
            )}
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {states.map((s) => (
            <Link
              key={s.id}
              href={`${adminUrl("/orders")}?status=${s.id}`}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border border-slate-200 hover:bg-slate-50 transition"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
              <span className="text-slate-400">{countByState.get(s.id) || 0}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <p className="px-4 py-2 text-[11px] text-slate-500 border-b border-slate-100 flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-400" /> Nuevo / pendiente de enviar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-slate-300" /> Enviado o entregado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-red-50 border border-red-300" /> Reembolsado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-100 border border-slate-300" /> Cancelado o error de pago
            </span>
          </p>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">ID / Ref</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Destino</th>
                <th className="px-4 py-3">Líneas</th>
                <th className="px-4 py-3">Pago</th>
                <th className="px-4 py-3">Estado / Seguimiento</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr
                  key={o.id}
                  className={`align-top transition ${rowTone(o.state)}`}
                >
                  <td className="px-4 py-3 font-bold text-slate-900">
                    <Link href={adminUrl(`/orders/${o.id}`)} className="hover:underline text-brand-700">
                      {o.reference}
                    </Link>{" "}
                    {o.testMode && (
                      <span className="text-[9px] font-black bg-amber-300 text-amber-950 px-1.5 py-0.5 rounded">PRUEBA</span>
                    )}
                    {o.supplierOrderId && (
                      <span className="text-[9px] font-black bg-orange-200 text-orange-800 px-1.5 py-0.5 rounded ml-1" title={`AliExpress: ${o.supplierOrderId}`}>AE</span>
                    )}
                    <span className="text-[10px] text-slate-400 block">
                      #{o.id}
                      {o.legacyId ? ` (PS:${o.legacyId})` : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {o.customer ? (
                      <>
                        <Link href={adminUrl(`/customers/${o.customer.id}`)} className="block font-semibold text-slate-800 hover:text-brand-700 hover:underline">
                          {o.customer.firstName} {o.customer.lastName}
                        </Link>
                        <div className="text-[11px] text-slate-400">
                          {maskEmail(o.customer.email)}
                        </div>
                      </>
                    ) : (
                      "Invitado"
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {o.deliveryAddress
                      ? `${o.deliveryAddress.postcode || ""} ${o.deliveryAddress.city}`
                      : "-"}
                  </td>
                  <td className="px-4 py-3 font-semibold">{o._count.items} prod.</td>
                  <td className="px-4 py-3">{o.paymentMethod}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${
                        o.state?.shipped || o.state?.delivered ? "bg-emerald-600 text-white" : "bg-blue-50 text-blue-800"
                      }`}
                    >
                      {o.state?.name || "Sin estado"}
                    </span>
                    {(o.shippingNumber || o.supplierTrackingNumber) ? (
                      <div className="mt-2 min-w-[200px]">
                        <OrderLiveTracking
                          trackingNumber={(o.shippingNumber || o.supplierTrackingNumber)!}
                          carrier={o.supplierCarrier}
                          orderReference={o.reference}
                          buttonLabel="📦 Tracking en vivo"
                        />
                      </div>
                    ) : (
                      (o.state?.shipped || o.state?.delivered) && (
                        <p className="text-[10px] text-slate-400 mt-1">Sin nº seguimiento</p>
                      )
                    )}
                  </td>
                  <td className="px-4 py-3 font-extrabold text-slate-900">
                    {Number(o.totalPaidTaxIncl || 0).toFixed(2)} €
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(o.createdAt).toLocaleDateString("es-ES")}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1.5 items-start">
                      <Link
                        href={adminUrl(`/orders/${o.id}`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 text-[11px] transition whitespace-nowrap"
                      >
                        Ver pedido →
                      </Link>
                      {o.invoices[0] && (
                        <Link
                          href={adminUrl(`/invoices/${o.invoices[0].id}`)}
                          className="text-[11px] font-bold text-emerald-700 hover:underline whitespace-nowrap"
                        >
                          Factura FA-{String(o.invoices[0].number).padStart(6, "0")}
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={`${adminUrl("/orders")}?page=${page - 1}${q ? `&q=${encodeURIComponent(q)}` : ""}${
                    statusParam ? `&status=${encodeURIComponent(statusParam)}` : ""
                  }`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={`${adminUrl("/orders")}?page=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}${
                    statusParam ? `&status=${encodeURIComponent(statusParam)}` : ""
                  }`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  Siguiente →
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
