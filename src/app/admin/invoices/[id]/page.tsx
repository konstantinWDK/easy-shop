import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PrintInvoiceButton } from "@/components/PrintInvoiceButton";
import { adminUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const invoiceId = Number(params.id);
  if (!invoiceId || isNaN(invoiceId)) notFound();

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      order: {
        include: {
          customer: true,
          invoiceAddress: true,
          deliveryAddress: true,
          items: true,
          cartRules: { select: { code: true, name: true, valueTaxIncl: true } },
        },
      },
    },
  });

  if (!invoice) notFound();

  const baseExcl = Number(invoice.totalPaidTaxExcl || 0);
  const totalIncl = Number(invoice.totalPaidTaxIncl || 0);
  const totalVat = Math.max(0, totalIncl - baseExcl);
  const shippingIncl = Number(invoice.totalShippingTaxIncl || 0);
  const discountIncl = Number(invoice.totalDiscountTaxIncl || 0);
  const billAddr = invoice.order.invoiceAddress || invoice.order.deliveryAddress;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="no-print flex items-center justify-between">
        <Link
          href={adminUrl("/invoices")}
          className="text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          ← Volver al listado de facturas
        </Link>
        <PrintInvoiceButton />
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-8 md:p-12 shadow-sm space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">
              Juguetes <span className="text-brand-600">MAX</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Factura Oficial de Venta Online
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block bg-slate-900 text-white text-xs font-extrabold px-3 py-1 rounded-lg">
              FACTURA #FA-{String(invoice.number).padStart(6, "0")}
            </span>
            <p className="text-xs text-slate-500 mt-2">
              Fecha de emisión: {new Date(invoice.issuedAt).toLocaleDateString("es-ES")}
            </p>
            <p className="text-xs text-slate-500">
              Ref. Pedido: <strong>{invoice.order.reference}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 space-y-1">
            <p className="font-extrabold text-slate-900 uppercase">Datos de Facturación</p>
            {billAddr ? (
              <>
                <p className="font-bold text-slate-800">
                  {billAddr.firstName} {billAddr.lastName}
                </p>
                {billAddr.company && <p>{billAddr.company}</p>}
                {(billAddr.dni || billAddr.vatNumber) && (
                  <p>NIF / DNI: {billAddr.dni || billAddr.vatNumber}</p>
                )}
                <p>{billAddr.address1}</p>
                {billAddr.address2 && <p>{billAddr.address2}</p>}
                <p>
                  {billAddr.postcode} {billAddr.city} ({billAddr.countryName})
                </p>
              </>
            ) : (
              <p>
                {invoice.order.customer
                  ? `${invoice.order.customer.firstName} ${invoice.order.customer.lastName}`
                  : "Cliente"}
              </p>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 space-y-1">
            <p className="font-extrabold text-slate-900 uppercase">Detalles de Pago</p>
            <p>
              Método de pago: <strong>{invoice.order.paymentMethod}</strong>
            </p>
            {invoice.order.shippingNumber && (
              <p>Nº Seguimiento Envío: {invoice.order.shippingNumber}</p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200 text-slate-600 uppercase">
                <th className="py-3">Referencia</th>
                <th className="py-3">Descripción del Producto</th>
                <th className="py-3 text-center">Cant.</th>
                <th className="py-3 text-right">Precio Ud. (s/IVA)</th>
                <th className="py-3 text-right">IVA %</th>
                <th className="py-3 text-right">Total (c/IVA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.order.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 font-mono text-slate-500">
                    {item.productReference || "-"}
                  </td>
                  <td className="py-3 font-semibold text-slate-900">
                    {item.productName}
                  </td>
                  <td className="py-3 text-center">{item.quantity}</td>
                  <td className="py-3 text-right">
                    {Number(item.unitPriceTaxExcl || 0).toFixed(2)} €
                  </td>
                  <td className="py-3 text-right">
                    {Number(item.taxRate || 21).toFixed(0)}%
                  </td>
                  <td className="py-3 text-right font-bold text-slate-900">
                    {Number(item.totalPriceTaxIncl || 0).toFixed(2)} €
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-200">
          <div className="w-full max-w-xs space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Base Imponible (sin IVA):</span>
              <span className="font-semibold">{baseExcl.toFixed(2)} €</span>
            </div>
            {discountIncl > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>
                  Descuento aplicado
                  {invoice.order.cartRules.length > 0
                    ? ` (${invoice.order.cartRules.map((c) => c.code).join(", ")})`
                    : ""}
                  :
                </span>
                <span>-{discountIncl.toFixed(2)} €</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Gastos de Envío (IVA incl.):</span>
              <span className="font-semibold">{shippingIncl.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Cuota IVA:</span>
              <span className="font-semibold">{totalVat.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-base font-black text-slate-900 pt-2 border-t border-slate-200">
              <span>TOTAL FACTURA:</span>
              <span className="text-brand-600">{totalIncl.toFixed(2)} €</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

