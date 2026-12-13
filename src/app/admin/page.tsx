import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { maskEmail } from "@/lib/security";
import { adminUrl } from "@/lib/urls";
import { AdminRecentSupport } from "@/components/AdminRecentSupport";
import { AdminDashboardCharts } from "@/components/AdminDashboardCharts";
import { AdminProductStats } from "@/components/AdminProductStats";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({ searchParams }: { searchParams?: { meses?: string } }) {
  const months = [6, 12, 24].includes(Number(searchParams?.meses)) ? Number(searchParams?.meses) : 12;
  let stats = {
    products: 0,
    categories: 0,
    images: 0,
    customers: 0,
    orders: 0,
    invoices: 0,
    employees: 0,
    revenueTotal: 0,
  };

  let recentOrders: Array<{
    id: number;
    reference: string;
    paymentMethod: string;
    totalPaidTaxIncl: unknown;
    createdAt: Date;
    customer: { firstName: string; lastName: string; email: string } | null;
    state: { name: string; color: string } | null;
  }> = [];

  try {
    const [products, categories, images, customers, orders, invoices, employees, revAgg] =
      await Promise.all([
        prisma.product.count(),
        prisma.category.count(),
        prisma.productImage.count(),
        prisma.customer.count(),
        prisma.order.count(),
        prisma.invoice.count(),
        prisma.employee.count(),
        prisma.order.aggregate({
          _sum: { totalPaidTaxIncl: true },
          where: { valid: true },
        }),
      ]);

    stats = {
      products,
      categories,
      images,
      customers,
      orders,
      invoices,
      employees,
      revenueTotal: Number(revAgg._sum.totalPaidTaxIncl || 0),
    };

    recentOrders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        customer: { select: { firstName: true, lastName: true, email: true } },
        state: { select: { name: true, color: true } },
      },
    });
  } catch {
    // DB not initialized yet
  }

  const cards = [
    { label: "Productos Migrados", value: stats.products, href: "/panel-jmax-8f4k9x/products" },
    { label: "Fotos de Productos", value: stats.images, href: "/panel-jmax-8f4k9x/products" },
    { label: "Categorías", value: stats.categories, href: "/panel-jmax-8f4k9x/categories" },
    { label: "Clientes", value: stats.customers, href: "/panel-jmax-8f4k9x/customers" },
    { label: "Pedidos Totales", value: stats.orders, href: "/panel-jmax-8f4k9x/orders" },
    { label: "Facturas Emitidas", value: stats.invoices, href: "/panel-jmax-8f4k9x/invoices" },
    { label: "Trabajadores", value: stats.employees, href: "/panel-jmax-8f4k9x/employees" },
    {
      label: "Facturación Histórica",
      value: `${stats.revenueTotal.toLocaleString("es-ES", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} €`,
      href: "/panel-jmax-8f4k9x/invoices",
    },
    {
      label: "Pasarela PayPal",
      value: "Max Shop · Live",
      href: adminUrl("/paypal"),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-brand-500 shadow-sm transition"
          >
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {c.label}
            </p>
            <p className="text-2xl font-black text-slate-900 mt-2">{c.value}</p>
          </Link>
        ))}
      </div>

      <AdminDashboardCharts months={months} />

      <AdminProductStats months={months} />

      <AdminRecentSupport />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">Últimos Pedidos</h2>
          <Link
            href="/panel-jmax-8f4k9x/orders"
            className="text-xs font-bold text-brand-600 hover:underline"
          >
            Ver todos los pedidos →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Ref.</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Método Pago</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Total (IVA incl.)</th>
                <th className="px-4 py-3">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-slate-900">{o.reference}</td>
                  <td className="px-4 py-3">
                    {o.customer
                      ? `${o.customer.firstName} ${o.customer.lastName} (${maskEmail(
                          o.customer.email
                        )})`
                      : "Cliente invitado"}
                  </td>
                  <td className="px-4 py-3">{o.paymentMethod}</td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-semibold">
                      {o.state?.name || "Procesado"}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-extrabold text-slate-900">
                    {Number(o.totalPaidTaxIncl || 0).toFixed(2)} €
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(o.createdAt).toLocaleDateString("es-ES")}
                  </td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Aún no hay pedidos cargados. Ejecuta el script de migración para importar los
                    1.283 pedidos de PrestaShop.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

