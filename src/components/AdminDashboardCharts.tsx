import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { adminUrl } from "@/lib/urls";
import { AdminBarChart } from "./AdminBarChart";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Gráficos del panel: pedidos y registros de clientes por mes. */
export async function AdminDashboardCharts({ months }: { months: number }) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (months - 1));

  const [orders, customers] = await Promise.all([
    prisma.$queryRaw<Array<{ m: Date; n: bigint; revenue: number | null }>>`
      SELECT date_trunc('month', "createdAt") AS m, COUNT(*) AS n,
             SUM(CASE WHEN valid THEN "totalPaidTaxIncl" ELSE 0 END)::float AS revenue
      FROM "Order" WHERE "createdAt" >= ${start} AND "testMode" = false
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<Array<{ m: Date; registered: bigint; guests: bigint }>>`
      SELECT date_trunc('month', "createdAt") AS m,
             COUNT(*) FILTER (WHERE NOT "isGuest") AS registered,
             COUNT(*) FILTER (WHERE "isGuest") AS guests
      FROM "Customer" WHERE "createdAt" >= ${start} AND NOT deleted
      GROUP BY 1 ORDER BY 1`,
  ]);

  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const oMap = new Map(orders.map((r) => [key(new Date(r.m)), r]));
  const cMap = new Map(customers.map((r) => [key(new Date(r.m)), r]));
  const slots: Date[] = Array.from({ length: months }, (_, i) => new Date(start.getFullYear(), start.getMonth() + i, 1));
  const label = (d: Date) => `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
  const eur = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 0 })} €`;

  const orderData = slots.map((d) => {
    const r = oMap.get(key(d));
    return { label: label(d), value: Number(r?.n || 0), detail: `Facturado: ${eur(Number(r?.revenue || 0))}` };
  });
  const custData = slots.map((d) => {
    const r = cMap.get(key(d));
    return { label: label(d), value: Number(r?.registered || 0), detail: `+ ${Number(r?.guests || 0)} compras como invitado` };
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-bold text-slate-500">Periodo:</span>
        {[6, 12, 24].map((m) => (
          <Link
            key={m}
            href={`${adminUrl("")}?meses=${m}`}
            className={`px-3 py-1 rounded-full font-bold border ${m === months ? "bg-slate-900 text-white border-slate-900" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            {m} meses
          </Link>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <AdminBarChart title="Pedidos por mes" subtitle="Sin pedidos de prueba" data={orderData} />
        <AdminBarChart title="Clientes registrados por mes" subtitle="Cuentas nuevas" data={custData} />
      </div>
    </div>
  );
}
