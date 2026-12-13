import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { adminUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

export default async function AdminInvoicesPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 25;

  let total = 0;
  let invoices: Array<{
    id: number;
    legacyId: number | null;
    number: number;
    totalPaidTaxExcl: unknown;
    totalPaidTaxIncl: unknown;
    totalShippingTaxIncl: unknown;
    issuedAt: Date;
    order: {
      reference: string;
      paymentMethod: string;
      customer: { firstName: string; lastName: string } | null;
    };
  }> = [];

  try {
    total = await prisma.invoice.count();
    invoices = await prisma.invoice.findMany({
      orderBy: { number: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        order: {
          select: {
            reference: true,
            paymentMethod: true,
            customer: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
  } catch {
    // DB not initialized
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Gestión de Facturas ({total})
          </h2>
          <p className="text-xs text-slate-500">
            Facturas contables migradas de PrestaShop y nuevas facturas generadas con desglose de IVA
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Nº Factura</th>
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Base Imponible</th>
                <th className="px-4 py-3">IVA</th>
                <th className="px-4 py-3">Total Factura</th>
                <th className="px-4 py-3">Fecha Emisión</th>
                <th className="px-4 py-3">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => {
                const excl = Number(inv.totalPaidTaxExcl || 0);
                const incl = Number(inv.totalPaidTaxIncl || 0);
                const vat = Math.max(0, incl - excl);

                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-extrabold text-slate-900">
                      #FA-{String(inv.number).padStart(6, "0")}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-700">
                      {inv.order.reference}
                    </td>
                    <td className="px-4 py-3">
                      {inv.order.customer
                        ? `${inv.order.customer.firstName} ${inv.order.customer.lastName}`
                        : "Cliente"}
                    </td>
                    <td className="px-4 py-3">{excl.toFixed(2)} €</td>
                    <td className="px-4 py-3">{vat.toFixed(2)} €</td>
                    <td className="px-4 py-3 font-black text-slate-900">
                      {incl.toFixed(2)} €
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(inv.issuedAt).toLocaleDateString("es-ES")}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={adminUrl(`/invoices/${inv.id}`)}
                        className="text-brand-600 font-bold hover:underline"
                      >
                        Ver / Imprimir PDF →
                      </Link>
                    </td>
                  </tr>
                );
              })}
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
                  href={adminUrl(`/invoices?page=${page - 1}`)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={adminUrl(`/invoices?page=${page + 1}`)}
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

