import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { adminUrl } from "@/lib/urls";
import { AdminOrderActions } from "@/components/AdminOrderActions";
import { OrderLiveTracking } from "@/components/OrderLiveTracking";
import { AdminOrderMessage, AdminOrderRefund } from "@/components/AdminOrderDetailClient";
import { canRefundOnline } from "@/lib/payments";
import { orderVars } from "@/lib/order-templates";
import { unitPrices, roundCents } from "@/lib/pricing";
import { formatAddressForAliExpress, extractAliExpressProductId } from "@/lib/aliexpress";

export const dynamic = "force-dynamic";

const eur = (v: unknown) =>
  `${Number(v || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const PROVIDER_LABEL: Record<string, string> = {
  paypal: "PayPal",
  braintree: "Braintree",
  stripe: "Stripe",
  manual: "Manual",
};

function AddressCard({ title, a }: { title: string; a: any }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-sm space-y-1 shadow-2xs">
      <p className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">{title}</p>
      {a ? (
        <>
          <p className="font-black text-base text-slate-900">
            {a.firstName} {a.lastName}
            {a.company ? ` · ${a.company}` : ""}
          </p>
          <p className="text-slate-700 leading-snug">{a.address1}</p>
          {a.address2 && <p className="text-slate-700 leading-snug">{a.address2}</p>}
          <p className="text-slate-700 font-medium">
            {a.postcode} {a.city}
            {a.stateName ? ` (${a.stateName})` : ""} · <strong className="text-slate-900">{a.countryName}</strong>
          </p>
          {(a.phone || a.phoneMobile) && (
            <p className="font-mono font-bold text-slate-900 pt-1 text-sm">
              📞 {[a.phone, a.phoneMobile].filter(Boolean).join(" / ")}
            </p>
          )}
          {a.dni && <p className="text-xs font-mono text-slate-500">DNI/NIF: {a.dni}</p>}
        </>
      ) : (
        <p className="text-slate-400 text-sm">Sin dirección</p>
      )}
    </div>
  );
}

export default async function AdminOrderDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) notFound();

  const [order, allStates, messageTemplates, orderEmailLogs] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        customer: { include: { _count: { select: { orders: true } } } },
        deliveryAddress: true,
        invoiceAddress: true,
        state: true,
        items: {
          include: {
            product: {
              select: {
                slug: true,
                sourceUrl: true,
                price: true,
                taxRate: true,
                images: {
                  orderBy: [{ isCover: "desc" }, { position: "asc" }],
                  take: 1,
                  select: { url: true },
                },
              },
            },
            variant: {
              select: {
                sku: true,
                priceImpact: true,
                attributes: {
                  include: {
                    attributeValue: {
                      select: {
                        name: true,
                        color: true,
                        group: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        invoices: { select: { id: true, number: true } },
        payments: { orderBy: { createdAt: "asc" } },
        cartRules: { select: { code: true, name: true } },
        refunds: {
          orderBy: { createdAt: "desc" },
          include: { employee: { select: { firstName: true, lastName: true } } },
        },
        history: {
          orderBy: { createdAt: "desc" },
          include: {
            state: { select: { name: true, color: true } },
            employee: { select: { firstName: true, lastName: true } },
          },
        },
        threads: {
          orderBy: { updatedAt: "desc" },
          include: {
            messages: {
              orderBy: { createdAt: "asc" },
              include: { employee: { select: { firstName: true, lastName: true } } },
            },
          },
        },
      },
    }),
    prisma.orderState.findMany({
      orderBy: { position: "asc" },
      select: { id: true, name: true, sendEmail: true, hidden: true, emailSubject: true, emailBody: true },
    }),
    prisma.messageTemplate.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    prisma.emailLog.findMany({
      where: { orderId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, to: true, subject: true, kind: true, status: true, error: true, messageId: true, bodyText: true, createdAt: true },
    }),
  ]);
  if (!order) notFound();

  // Pedidos de proveedor anteriores (reemplazados / extraviados)
  let replacedSupplierOrders: Array<{
    supplierOrderId: string;
    supplierCarrier?: string | null;
    supplierTrackingNumber?: string | null;
    supplierTrackingUrl?: string | null;
    reason?: string;
    replacedAt: string;
  }> = [];
  try {
    if (order.supplierSource && order.supplierSource.startsWith("{")) {
      const s = JSON.parse(order.supplierSource);
      if (Array.isArray(s.replaced)) replacedSupplierOrders = s.replaced;
    }
  } catch {
    // ignore
  }
  // Estados ocultos (pasarelas antiguas) no se ofrecen, salvo el actual.
  const states = allStates
    .filter((s) => !s.hidden || s.id === order.stateId)
    .map((s) => ({
      id: s.id,
      name: s.name,
      sendEmail: s.sendEmail,
      emailSubject: s.emailSubject,
      emailBody: s.emailBody,
    }));
  const baseOrderVars = orderVars(order);
  const aliAddress = formatAddressForAliExpress(order.deliveryAddress);
  const aliProducts = order.items.map((it) => ({
    name: it.productName,
    aeProductId: extractAliExpressProductId(it.product?.sourceUrl),
    sourceUrl: it.product?.sourceUrl || null,
    quantity: it.quantity,
    variantLabel: (it.variant?.attributes || [])
      .map((a) => `${a.attributeValue.group.name}: ${a.attributeValue.name}`)
      .join(" / "),
  }));
  const templateOptions = [
    ...messageTemplates.map((t) => ({ value: `tpl:${t.id}`, label: t.name, group: "Plantillas de mensaje" })),
    ...allStates.filter((s) => s.emailBody && !s.hidden).map((s) => ({ value: `state:${s.id}`, label: s.name, group: "Plantilla de estado" })),
  ];

  const csrfToken = getOrCreateCsrfToken();
  const refunded = order.refunds
    .filter((r) => r.status !== "FAILED" && r.status !== "CANCELLED")
    .reduce((s, r) => s + Number(r.amount), 0);
  const available = Math.max(0, Math.round((Number(order.totalPaidTaxIncl) - refunded) * 100) / 100);
  const messages = order.threads.flatMap((t) => t.messages.map((m) => ({ ...m, threadId: t.id })));
  messages.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  const customerName = order.customer ? `${order.customer.firstName} ${order.customer.lastName}`.trim() : "Invitado";

  return (
    <div className="space-y-6 w-full">
      {/* Barra superior de navegación y ID */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <Link href={adminUrl("/orders")} className="text-sm font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 transition">
          <span>←</span>
          <span>Volver al listado de pedidos</span>
        </Link>
        <span className="text-xs font-mono text-slate-500 font-semibold bg-white px-3 py-1 rounded-lg border border-slate-200 shadow-2xs">
          ID Pedido: #{order.id}
          {order.legacyId ? ` · PrestaShop #${order.legacyId}` : ""}
        </span>
      </div>

      {/* Cabecera del Pedido: Sólida pizarra oscura (SIN degradado morado), amplia y grande */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs uppercase tracking-widest text-slate-400 font-extrabold">Referencia del Pedido</span>
            {order.testMode && (
              <span className="text-xs font-black bg-amber-400 text-amber-950 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-sans">
                PRUEBA · SANDBOX
              </span>
            )}
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black font-mono tracking-tight text-white">
            {order.reference}
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mt-2 flex flex-wrap items-center gap-2">
            <span>📅 {new Date(order.createdAt).toLocaleString("es-ES")}</span>
            <span className="text-slate-600">·</span>
            <span>Método de pago: <strong className="text-white">{order.paymentMethod}</strong></span>
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">{eur(order.totalPaidTaxIncl)}</p>
          <div className="mt-2.5 flex flex-wrap sm:justify-end items-center gap-2">
            <span
              className="inline-block px-4 py-1.5 rounded-full text-xs sm:text-sm font-black tracking-wide shadow-sm"
              style={{ backgroundColor: order.state?.color || "#64748b" }}
            >
              {order.state?.name || "Sin estado"}
            </span>
            {refunded > 0 && (
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-red-950 border border-red-800 text-red-200">
                Reembolsado: {eur(refunded)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Grid a todo el ancho: 8 columnas contenido principal, 4 columnas barra lateral */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Datos del Cliente y Direcciones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-sm space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">👤 Datos del Cliente</h3>
                {order.customer && (
                  <Link
                    href={adminUrl(`/customers/${order.customer.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-50 hover:bg-brand-600 text-brand-700 hover:text-white border border-brand-200 px-3 py-1 text-xs font-bold transition"
                  >
                    Ver ficha cliente →
                  </Link>
                )}
              </div>

              <div>
                {order.customer ? (
                  <Link href={adminUrl(`/customers/${order.customer.id}`)} className="block font-black text-base sm:text-lg text-slate-900 hover:text-brand-700 hover:underline">
                    {customerName}
                  </Link>
                ) : (
                  <p className="font-black text-base sm:text-lg text-slate-900">{customerName}</p>
                )}
                {order.customer && (
                  <div className="space-y-1 mt-1 text-sm">
                    <a href={`mailto:${order.customer.email}`} className="block text-brand-600 font-bold hover:underline break-all">
                      ✉️ {order.customer.email}
                    </a>
                    <p className="text-slate-500 text-xs">
                      {order.customer._count.orders} pedido(s) realizados · {order.customer.isGuest ? "Compró como Invitado" : "Usuario Registrado"}
                    </p>
                  </div>
                )}
              </div>

              {(order.deliveryAddress?.phoneMobile || order.deliveryAddress?.phone) && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="font-mono font-bold text-slate-900 text-sm">
                    📞 {[order.deliveryAddress.phoneMobile, order.deliveryAddress.phone].filter(Boolean).join(" / ")}
                  </p>
                </div>
              )}
            </section>

            <AddressCard title="📍 Dirección de Envío" a={order.deliveryAddress} />
            {order.invoiceAddressId !== order.deliveryAddressId && (
              <div className="sm:col-span-2">
                <AddressCard title="🧾 Dirección de Facturación" a={order.invoiceAddress} />
              </div>
            )}
          </div>

          {/* Tabla de Productos Ampliada */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>🧸</span>
                <span>Líneas de Producto ({order.items.length})</span>
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/80 text-slate-600 uppercase text-xs font-black tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-5 py-3.5 text-left">Producto</th>
                    <th className="px-5 py-3.5 text-right">Precio Unitario</th>
                    <th className="px-5 py-3.5 text-center">Cantidad</th>
                    <th className="px-5 py-3.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((it) => {
                    const thumbUrl = it.product?.images?.[0]?.url || "/placeholder-toy.svg";
                    const attrs = it.variant?.attributes || [];
                    const unitPaid = Number(it.unitPriceTaxIncl || 0);
                    const totalPaid = Number(it.totalPriceTaxIncl || 0);
                    const regularUnit = it.product
                      ? unitPrices(
                          Number(it.product.price || 0),
                          Number(it.variant?.priceImpact || 0),
                          Number(it.taxRate ?? it.product.taxRate ?? 21)
                        ).unitIncl
                      : unitPaid;
                    const hasLineDiscount = regularUnit > unitPaid + 0.01;
                    const regularTotal = roundCents(regularUnit * it.quantity);
                    const offPct = hasLineDiscount ? Math.round((1 - unitPaid / regularUnit) * 100) : 0;
                    return (
                      <tr key={it.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-4">
                            <img
                              src={thumbUrl}
                              alt={it.productName}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-slate-200 bg-slate-50 object-contain p-1.5 shrink-0 shadow-2xs"
                            />
                            <div className="min-w-0 space-y-1">
                              {it.product ? (
                                <Link href={`/producto/${it.product.slug}`} className="font-bold text-base text-slate-900 hover:text-brand-600 hover:underline block leading-snug">
                                  {it.productName}
                                </Link>
                              ) : (
                                <span className="font-bold text-base text-slate-900 block leading-snug">{it.productName}</span>
                              )}
                              {attrs.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {attrs.map((attr, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800"
                                    >
                                      {attr.attributeValue.color && (
                                        <span
                                          className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                                          style={{ backgroundColor: attr.attributeValue.color }}
                                        />
                                      )}
                                      <span>
                                        {attr.attributeValue.group.name}: {attr.attributeValue.name}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}
                              {(it.productReference || it.variant?.sku) && (
                                <span className="block text-xs font-mono text-slate-400">
                                  Ref: {it.productReference || it.variant?.sku}
                                </span>
                              )}
                              {it.product?.sourceUrl && (
                                <a
                                  href={it.product.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700 hover:underline pt-0.5"
                                >
                                  <span>🔗 Ver producto en AliExpress ↗</span>
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right font-medium text-slate-700 whitespace-nowrap">
                          {hasLineDiscount && (
                            <span className="block text-xs text-slate-400 line-through">{eur(regularUnit)}</span>
                          )}
                          <span>{eur(unitPaid)}</span>
                          {offPct > 0 && (
                            <span className="ml-1.5 inline-block rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-extrabold">
                              -{offPct}%
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center whitespace-nowrap">
                          <span className="inline-block px-3 py-1 rounded-full bg-slate-100 font-bold text-slate-800 text-sm">
                            {it.quantity}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right font-black text-slate-900 text-base whitespace-nowrap">
                          {hasLineDiscount && (
                            <span className="block text-xs font-medium text-slate-400 line-through">{eur(regularTotal)}</span>
                          )}
                          <span>{eur(totalPaid)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {(() => {
                  const productDiscountIncl = roundCents(
                    order.items.reduce((acc, it) => {
                      if (!it.product) return acc;
                      const unitPaid = Number(it.unitPriceTaxIncl || 0);
                      const regularUnit = unitPrices(
                        Number(it.product.price || 0),
                        Number(it.variant?.priceImpact || 0),
                        Number(it.taxRate ?? it.product.taxRate ?? 21)
                      ).unitIncl;
                      if (regularUnit > unitPaid + 0.01) {
                        return acc + roundCents((regularUnit - unitPaid) * it.quantity);
                      }
                      return acc;
                    }, 0)
                  );
                  const subtotalRegularIncl = roundCents(Number(order.totalProductsWt || 0) + productDiscountIncl);
                  const couponDiscountIncl = Number(order.totalDiscountsTaxIncl || 0);
                  return (
                    <tfoot className="bg-slate-50/60 text-sm border-t border-slate-200">
                      {productDiscountIncl > 0 ? (
                        <>
                          <tr>
                            <td colSpan={3} className="px-5 pt-3.5 text-right font-medium text-slate-600">
                              Subtotal Productos (PVP sin rebaja)
                            </td>
                            <td className="px-5 pt-3.5 text-right font-medium text-slate-500 whitespace-nowrap">
                              {eur(subtotalRegularIncl)}
                            </td>
                          </tr>
                          <tr>
                            <td colSpan={3} className="px-5 py-1 text-right font-semibold text-emerald-700">
                              Descuento en productos / promociones
                            </td>
                            <td className="px-5 py-1 text-right font-bold text-emerald-700 whitespace-nowrap">
                              -{eur(productDiscountIncl)}
                            </td>
                          </tr>
                          <tr>
                            <td colSpan={3} className="px-5 py-1 text-right font-medium text-slate-600">
                              Subtotal Productos (con descuento)
                            </td>
                            <td className="px-5 py-1 text-right font-bold text-slate-900 whitespace-nowrap">
                              {eur(order.totalProductsWt)}
                            </td>
                          </tr>
                        </>
                      ) : (
                        <tr>
                          <td colSpan={3} className="px-5 pt-3.5 text-right font-medium text-slate-600">
                            Subtotal Productos
                          </td>
                          <td className="px-5 pt-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                            {eur(order.totalProductsWt)}
                          </td>
                        </tr>
                      )}
                      {couponDiscountIncl > 0 && (
                        <tr>
                          <td colSpan={3} className="px-5 py-1 text-right font-medium text-emerald-700">
                            Cupón aplicado{order.cartRules.length ? ` (${order.cartRules.map((c) => c.code).join(", ")})` : ""}
                          </td>
                          <td className="px-5 py-1 text-right font-bold text-emerald-700 whitespace-nowrap">
                            -{eur(couponDiscountIncl)}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td colSpan={3} className="px-5 py-1 text-right font-medium text-slate-600">
                          Coste de Envío
                        </td>
                        <td className="px-5 py-1 text-right font-bold text-slate-900 whitespace-nowrap">
                          {eur(order.totalShippingTaxIncl)}
                        </td>
                      </tr>
                      <tr className="border-t border-slate-200">
                        <td colSpan={3} className="px-5 py-4 text-right font-black text-slate-900 text-base">
                          Total Pagado
                        </td>
                        <td className="px-5 py-4 text-right font-black text-xl text-slate-950 whitespace-nowrap">
                          {eur(order.totalPaidTaxIncl)}
                        </td>
                      </tr>
                    </tfoot>
                  );
                })()}
              </table>
            </div>
          </section>

          {/* Mensajes con el cliente / Notas internas */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>💬</span>
                <span>Mensajes y Notas Internas</span>
              </h3>
              {order.threads[0] && (
                <Link href={adminUrl(`/crm/${order.threads[0].id}`)} className="text-xs font-bold text-brand-600 hover:underline">
                  Abrir hilo completo en CRM →
                </Link>
              )}
            </div>

            <div className="space-y-3.5 max-h-[460px] overflow-y-auto pr-1">
              {messages.length === 0 && <p className="text-sm text-slate-400 py-2">Todavía no hay mensajes ni notas en este pedido.</p>}
              {messages.map((m) => {
                const staff = m.authorType === "STAFF";
                return (
                  <div key={m.id} className={`flex ${staff ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-2xs ${
                        m.isPrivate
                          ? "bg-amber-50 border border-amber-200 text-amber-950"
                          : staff
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      <p className="text-xs font-extrabold uppercase opacity-75 mb-1">
                        {m.isPrivate ? "🔒 Nota interna · " : ""}
                        {staff ? (m.employee ? `${m.employee.firstName} ${m.employee.lastName}` : "Tienda") : customerName}
                        {" · "}
                        {new Date(m.createdAt).toLocaleString("es-ES")}
                      </p>
                      {m.body}
                    </div>
                  </div>
                );
              })}
            </div>

            <AdminOrderMessage orderId={order.id} csrfToken={csrfToken} templates={templateOptions} initialShippingNumber={order.shippingNumber || ""} />

            {orderEmailLogs.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                  ✉️ Emails automáticos enviados ({orderEmailLogs.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                  {orderEmailLogs.map((em) => (
                    <details key={em.id} className="group">
                      <summary className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs cursor-pointer list-none hover:bg-slate-100/70">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              em.status === "SENT"
                                ? "bg-emerald-100 text-emerald-800"
                                : em.status === "FAILED"
                                ? "bg-red-100 text-red-700"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {em.status === "SENT" ? "Enviado" : em.status === "FAILED" ? "Error" : "No enviado"}
                          </span>
                          <span className="font-semibold text-slate-800 truncate">{em.subject}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                          {new Date(em.createdAt).toLocaleString("es-ES")}
                        </span>
                      </summary>
                      <div className="px-3.5 pb-3.5 pt-1 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                          <span>Para: {em.to} · Tipo: <strong className="font-mono text-slate-700">{em.kind}</strong></span>
                          {em.messageId && (
                            <span className="font-mono text-[10px] text-slate-400 break-all">
                              UUID: {em.messageId}
                            </span>
                          )}
                        </div>
                        {em.bodyText && (
                          <pre className="whitespace-pre-wrap font-sans bg-white border border-slate-200 rounded-lg p-3 text-slate-700 text-xs">
                            {em.bodyText}
                          </pre>
                        )}
                        {em.error && <p className="text-red-600 font-bold">Error: {em.error}</p>}
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Reembolsos */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs">
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <span>💸</span>
              <span>Reembolsos y Abonos</span>
            </h3>
            {order.refunds.length > 0 && (
              <ul className="divide-y divide-slate-100 text-sm">
                {order.refunds.map((r) => (
                  <li key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-slate-900">{eur(r.amount)}</strong> · {PROVIDER_LABEL[r.provider] || r.provider}
                      {r.providerRefundId ? ` (${r.providerRefundId})` : ""}
                      {r.reason ? <span className="block text-slate-500 text-xs whitespace-pre-wrap mt-0.5">{r.reason}</span> : null}
                    </span>
                    <span className="text-right">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                          r.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "FAILED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {r.status}
                      </span>
                      <span className="block text-xs text-slate-400 mt-0.5">
                        {new Date(r.createdAt).toLocaleString("es-ES")}
                        {r.employee ? ` · ${r.employee.firstName}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <AdminOrderRefund
              orderId={order.id}
              csrfToken={csrfToken}
              available={available}
              payments={order.payments.map((p) => ({
                id: p.id,
                provider: p.provider,
                method: p.method,
                transactionId: p.transactionId,
                amount: Number(p.amount),
                testMode: p.testMode,
                refundable: Boolean(p.transactionId) && canRefundOnline(p.provider, p.testMode),
              }))}
            />
          </section>
        </div>

        {/* Columna Lateral Derecha: Seguimiento, AliExpress y Gestión */}
        <div className="xl:col-span-4 space-y-6">
          {(order.shippingNumber || order.supplierTrackingNumber) && (
            <section className="bg-white rounded-2xl border-2 border-brand-200 p-5 sm:p-6 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-brand-700 flex items-center gap-1.5">
                  <span>📦</span> Seguimiento en vivo (Cliente)
                </h3>
                <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md">
                  {order.shippingNumber || order.supplierTrackingNumber}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Transportista: <strong className="text-slate-900">{order.supplierCarrier || "EcoScooting / Correos / Asignado"}</strong>
              </p>
              <OrderLiveTracking
                trackingNumber={(order.shippingNumber || order.supplierTrackingNumber)!}
                carrier={order.supplierCarrier}
                orderReference={order.reference}
                buttonLabel="📦 Ver seguimiento en tiempo real"
              />
            </section>
          )}

          {(order.supplierOrderId || replacedSupplierOrders.length > 0) && (
            <section className="bg-gradient-to-br from-orange-50 via-amber-50/50 to-orange-100/40 rounded-2xl border border-orange-300 p-5 sm:p-6 text-sm space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-orange-800 flex items-center gap-1.5">
                  <span>🛒</span> Proveedor (AliExpress)
                </h3>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {order.supplierOrderId ? "Conectado ✓" : "Historial"}
                </span>
              </div>

              {order.supplierOrderId && (
                <div className="bg-white/95 rounded-xl p-3.5 border border-orange-200/60 space-y-2 font-mono text-xs shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-slate-500 text-xs font-bold">Pedido AliExpress Activo:</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-sans">
                      En curso ✓
                    </span>
                  </div>
                  {(() => {
                    const activeAeIds = (order.supplierOrderId || "")
                      .split(/[,\s]+/)
                      .map((s) => s.trim().replace(/^,+|,+$/g, ""))
                      .filter(Boolean);
                    if (activeAeIds.length <= 1) {
                      const singleId = activeAeIds[0] || order.supplierOrderId || "";
                      return (
                        <p className="font-bold text-slate-900 flex items-center justify-between text-sm">
                          <span className="font-sans text-slate-500 text-xs">ID AliExpress:</span>
                          <a
                            href={`https://www.aliexpress.com/p/order/detail.html?orderId=${encodeURIComponent(singleId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-orange-700 hover:underline font-black"
                          >
                            {singleId} ↗
                          </a>
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-1.5 pt-1">
                        <span className="font-sans text-slate-500 text-xs font-bold block">
                          IDs AliExpress ({activeAeIds.length} paquetes / proveedores):
                        </span>
                        {activeAeIds.map((aeId, i) => (
                          <div key={i} className="flex items-center justify-between bg-orange-50/80 px-2.5 py-1.5 rounded-lg border border-orange-200/60 text-xs">
                            <span className="font-sans text-slate-600 font-semibold">
                              Paquete {i + 1}{i > 0 ? " (Compensación / Proveedor)" : ""}:
                            </span>
                            <a
                              href={`https://www.aliexpress.com/p/order/detail.html?orderId=${encodeURIComponent(aeId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-orange-700 hover:underline font-bold"
                            >
                              {aeId} ↗
                            </a>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  {order.supplierCarrier && (
                    <p className="text-slate-600 flex items-center justify-between text-xs pt-1 border-t border-orange-100">
                      <span className="font-sans text-slate-500">Transportista:</span>
                      <span className="font-sans font-semibold text-slate-800">{order.supplierCarrier}</span>
                    </p>
                  )}
                  {order.supplierTrackingNumber && (() => {
                    const trList = (order.supplierTrackingNumber || "")
                      .split(/[,\s]+/)
                      .map((s) => s.trim().replace(/^,+|,+$/g, ""))
                      .filter(Boolean);
                    if (trList.length <= 1) {
                      const tr = trList[0] || order.supplierTrackingNumber;
                      const url = order.supplierTrackingUrl || `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(tr)}&otherMailNoList=`;
                      return (
                        <p className="font-mono text-slate-700 flex items-center justify-between text-xs pt-1 border-t border-orange-100">
                          <span className="font-sans text-slate-500">Seguimiento:</span>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="text-orange-700 hover:underline font-bold">
                            {tr} ↗
                          </a>
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-1.5 pt-1 border-t border-orange-100">
                        <span className="font-sans text-slate-500 text-xs font-bold block">
                          Códigos de seguimiento ({trList.length} paquetes):
                        </span>
                        {trList.map((tr, i) => {
                          const url = `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(tr)}&otherMailNoList=`;
                          return (
                            <div key={i} className="flex items-center justify-between bg-slate-50 px-2.5 py-1 rounded border border-slate-200 text-xs">
                              <span className="font-sans text-slate-600">Envío {i + 1}:</span>
                              <a href={url} target="_blank" rel="noopener noreferrer" className="text-orange-700 hover:underline font-bold">
                                {tr} ↗
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {replacedSupplierOrders.length > 0 && (
                <div className="pt-2 border-t border-orange-200/80 space-y-2">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-600">
                    ❌ Pedidos de AliExpress anteriores ({replacedSupplierOrders.length}):
                  </p>
                  <div className="space-y-1.5">
                    {replacedSupplierOrders.map((ro, idx) => (
                      <div key={idx} className="bg-slate-100/90 rounded-xl p-2.5 border border-slate-200 text-xs font-mono space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="line-through text-slate-400 font-bold">
                              {ro.supplierOrderId}
                            </span>
                            <a
                              href={`https://www.aliexpress.com/p/order/detail.html?orderId=${encodeURIComponent(ro.supplierOrderId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-500 hover:text-orange-700 text-xs font-bold"
                            >
                              Abrir ↗
                            </a>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 font-sans">
                            Extraviado
                          </span>
                        </div>
                        {ro.supplierTrackingNumber && (
                          <p className="text-xs text-slate-400 flex items-center justify-between font-mono">
                            <span className="font-sans text-slate-400">Tracking anulado:</span>
                            <span className="line-through">{ro.supplierTrackingNumber}</span>
                          </p>
                        )}
                        <p className="text-xs text-slate-500 font-sans pt-0.5">
                          {ro.reason || "Extraviado en transporte"} · {new Date(ro.replacedAt).toLocaleDateString("es-ES")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Gestión de Pedido y Estados */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3 shadow-2xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">Gestión de Pedido y AliExpress</h3>
            <AdminOrderActions
              orderId={order.id}
              csrfToken={csrfToken}
              states={states}
              currentStateId={order.stateId}
              shippingNumber={order.shippingNumber}
              invoiceId={order.invoices[0]?.id ?? null}
              invoiceNumber={order.invoices[0]?.number ?? null}
              showNotify
              baseOrderVars={baseOrderVars}
              supplierOrderId={order.supplierOrderId}
              supplierCarrier={order.supplierCarrier}
              supplierTrackingNumber={order.supplierTrackingNumber}
              supplierTrackingUrl={order.supplierTrackingUrl}
              autoTrackingNotify={order.autoTrackingNotify ?? false}
              trackingNotifiedAt={order.trackingNotifiedAt ? order.trackingNotifiedAt.toISOString() : null}
              aliAddress={aliAddress}
              aliProducts={aliProducts}
            />
          </section>

          {/* Pagos */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-sm space-y-3 shadow-2xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">Pagos Registrados</h3>
            {order.payments.length === 0 && <p className="text-slate-400">Sin datos de pago.</p>}
            {order.payments.map((p) => (
              <div key={p.id} className="border-b border-slate-100 pb-2.5 last:border-0 space-y-0.5">
                <p className="font-black text-slate-900">
                  {eur(p.amount)} · {p.method}
                </p>
                <p className="text-slate-600 text-xs">
                  {p.testMode ? "🧪 " : ""}
                  {PROVIDER_LABEL[p.provider] || p.provider}
                  {p.status && p.status !== "COMPLETED" ? ` · ${p.status}` : ""}
                  {p.cardBrand ? ` · ${p.cardBrand}` : ""}
                  {p.cardLast4 ? ` ···${p.cardLast4}` : ""}
                </p>
                {p.transactionId && <p className="font-mono text-xs text-slate-400 break-all">{p.transactionId}</p>}
              </div>
            ))}
          </section>

          {/* Historial de Estados */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-sm shadow-2xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-600 mb-3">Historial de Estados</h3>
            <ol className="space-y-3">
              {order.history.map((h) => (
                <li key={h.id} className="flex gap-2.5 text-sm">
                  <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: h.state?.color || "#94a3b8" }} />
                  <div>
                    <strong className="text-slate-900">{h.state?.name || "—"}</strong>
                    <span className="block text-xs text-slate-400 mt-0.5 font-mono">
                      {new Date(h.createdAt).toLocaleString("es-ES")}
                      {h.employee ? ` · ${h.employee.firstName} ${h.employee.lastName}` : ""}
                      {h.note ? ` · ${h.note}` : ""}
                    </span>
                  </div>
                </li>
              ))}
              {order.history.length === 0 && <li className="text-slate-400">Sin historial registrado.</li>}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
