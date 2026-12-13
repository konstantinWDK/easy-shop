import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCustomerSession, getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import {
  CustomerAuthForms,
  CustomerLogoutButton,
} from "@/components/CustomerAccountClient";
import {
  CustomerProfileSection,
  CustomerAddressesSection,
  CustomerDeleteAccountSection,
} from "@/components/CustomerAccountManagement";
import { CustomerCrmReply } from "@/components/CustomerCrmReply";
import { CustomerNewSupportThread } from "@/components/CustomerNewSupportThread";
import { CustomerRequestInvoiceButton } from "@/components/CustomerRequestInvoiceButton";
import { OrderLiveTracking } from "@/components/OrderLiveTracking";
import { unitPrices, roundCents } from "@/lib/pricing";
import { User, Package, MessageCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CustomerAccountPage() {
  const csrfToken = getOrCreateCsrfToken();
  const session = getCustomerSession();

  let categories: Array<{ id: number; name: string; slug: string }> = [];
  try {
    categories = await prisma.category.findMany({
      where: { active: true, levelDepth: { gte: 2 } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      take: 18,
      select: { id: true, name: true, slug: true },
    });
  } catch {
    categories = [];
  }

  let customerData = null;
  let conversations: Array<{
    id: number;
    status: string;
    updatedAt: Date;
    order: { reference: string } | null;
    messages: Array<{ id: number; authorType: string; body: string; createdAt: Date }>;
  }> = [];

  if (session) {
    const customerId = Number(session.sub);
    if (Number.isInteger(customerId) && customerId > 0) {
      customerData = await prisma.customer.findUnique({
        where: { id: customerId },
        include: {
          addresses: {
            where: { deleted: false, active: true },
            orderBy: { id: "desc" },
          },
          orders: {
            orderBy: { createdAt: "desc" },
            take: 25,
            include: {
              state: true,
              items: {
                include: {
                  product: { select: { price: true, taxRate: true } },
                  variant: { select: { priceImpact: true } },
                },
              },
              invoices: true,
              cartRules: { select: { code: true, name: true, valueTaxIncl: true } },
            },
          },
        },
      });

      if (customerData && (!customerData.active || customerData.deleted)) {
        customerData = null;
      }

      if (customerData) {
        conversations = await prisma.customerThread.findMany({
          where: {
            OR: [
              { customerId: customerData.id },
              { email: customerData.email },
            ],
          },
          orderBy: { updatedAt: "desc" },
          take: 15,
          include: {
            order: { select: { reference: true } },
            messages: {
              where: { isPrivate: false },
              orderBy: { createdAt: "asc" },
              take: 100,
              select: { id: true, authorType: true, body: true, createdAt: true },
            },
          },
        });
      }
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <StoreHeader categories={categories} csrfToken={csrfToken} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="inline-flex items-center gap-2 text-2xl sm:text-3xl font-black text-slate-900">
              <User className="w-6 h-6 text-purple-600 shrink-0" />
              <span>Área Privada de Cliente — Easy Shop</span>
            </h1>
            <p className="text-xs text-slate-500">
              Gestiona tus datos personales, direcciones de entrega, pedidos y facturas
            </p>
          </div>
          {customerData && <CustomerLogoutButton csrfToken={csrfToken} />}
        </div>

        {!customerData ? (
          <CustomerAuthForms csrfToken={csrfToken} />
        ) : (
          <div className="space-y-8">
            {/* Customer Profile Summary + Easy Edit */}
            <CustomerProfileSection
              customer={{
                id: customerData.id,
                firstName: customerData.firstName,
                lastName: customerData.lastName,
                email: customerData.email,
                company: customerData.company,
                newsletter: customerData.newsletter,
              }}
              ordersCount={customerData.orders.length}
              addressesCount={customerData.addresses.length}
              csrfToken={csrfToken}
            />

            {/* Orders History */}
            <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Package className="w-5 h-5 text-purple-600" />
                <span>Mis Pedidos ({customerData.orders.length})</span>
              </h2>

              {customerData.orders.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                  Aún no tienes pedidos registrados con esta cuenta.{" "}
                  <Link href="/" className="text-brand-600 font-bold underline">
                    Explorar catálogo de gorras →
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {customerData.orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-slate-200 p-4 space-y-3 hover:border-brand-400 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-extrabold bg-slate-900 text-white px-2.5 py-1 rounded-lg">
                            Ref: {order.reference}
                          </span>
                          <span className="text-xs text-slate-500">
                            {new Date(order.createdAt).toLocaleDateString("es-ES")}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            {order.state?.name || order.paymentMethod || "Completado"}
                          </span>
                          <span className="text-sm font-black text-slate-900">
                            {Number(order.totalPaidTaxIncl).toFixed(2)} €
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {order.items.map((item) => {
                          const unitPaid = Number(item.unitPriceTaxIncl || 0);
                          const totalPaid = Number(item.totalPriceTaxIncl || 0);
                          const regularUnit = item.product
                            ? unitPrices(
                                Number(item.product.price || 0),
                                Number(item.variant?.priceImpact || 0),
                                Number(item.taxRate ?? item.product.taxRate ?? 21)
                              ).unitIncl
                            : unitPaid;
                          const hasDiscount = regularUnit > unitPaid + 0.01;
                          const regularTotal = roundCents(regularUnit * item.quantity);
                          const offPct = hasDiscount ? Math.round((1 - unitPaid / regularUnit) * 100) : 0;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between text-xs text-slate-700 gap-2"
                            >
                              <span>
                                <strong>{item.quantity}x</strong> {item.productName}
                                {offPct > 0 && (
                                  <span className="ml-1.5 inline-block rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-bold">
                                    -{offPct}%
                                  </span>
                                )}
                              </span>
                              <span className="font-semibold shrink-0">
                                {hasDiscount && (
                                  <span className="text-slate-400 line-through mr-1.5 font-normal">
                                    {regularTotal.toFixed(2)} €
                                  </span>
                                )}
                                {totalPaid.toFixed(2)} €
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {(() => {
                        const productDiscountIncl = roundCents(
                          order.items.reduce((acc, item) => {
                            if (!item.product) return acc;
                            const unitPaid = Number(item.unitPriceTaxIncl || 0);
                            const regularUnit = unitPrices(
                              Number(item.product.price || 0),
                              Number(item.variant?.priceImpact || 0),
                              Number(item.taxRate ?? item.product.taxRate ?? 21)
                            ).unitIncl;
                            if (regularUnit > unitPaid + 0.01) {
                              return acc + roundCents((regularUnit - unitPaid) * item.quantity);
                            }
                            return acc;
                          }, 0)
                        );
                        const subtotalRegularIncl = roundCents(Number(order.totalProductsWt || 0) + productDiscountIncl);
                        const couponDiscountIncl = Number(order.totalDiscountsTaxIncl || 0);
                        return (
                          <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                            {productDiscountIncl > 0 ? (
                              <>
                                <div className="flex items-center justify-between text-slate-500">
                                  <span>Subtotal productos (PVP)</span>
                                  <span>{subtotalRegularIncl.toFixed(2)} €</span>
                                </div>
                                <div className="flex items-center justify-between text-emerald-700 font-semibold">
                                  <span>Descuento en productos / promociones</span>
                                  <span>-{productDiscountIncl.toFixed(2)} €</span>
                                </div>
                              </>
                            ) : (
                              <div className="flex items-center justify-between text-slate-500">
                                <span>Subtotal productos</span>
                                <span>{Number(order.totalProductsWt).toFixed(2)} €</span>
                              </div>
                            )}
                            {couponDiscountIncl > 0 && (
                              <div className="flex items-center justify-between text-emerald-700 font-semibold">
                                <span>
                                  Cupón aplicado
                                  {order.cartRules.length > 0
                                    ? ` (${order.cartRules.map((c) => c.code).join(", ")})`
                                    : ""}
                                </span>
                                <span>-{couponDiscountIncl.toFixed(2)} €</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between text-slate-500">
                              <span>Gastos de envío</span>
                              <span>{Number(order.totalShippingTaxIncl).toFixed(2)} €</span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-slate-100 font-black text-slate-900 text-sm">
                              <span>Total pagado (IVA incl.)</span>
                              <span>{Number(order.totalPaidTaxIncl).toFixed(2)} €</span>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <div className="w-full sm:w-auto">
                          {order.shippingNumber && (
                            <OrderLiveTracking
                              trackingNumber={order.shippingNumber}
                              orderReference={order.reference}
                              buttonLabel="📦 Ver seguimiento en vivo"
                            />
                          )}
                        </div>
                        <div>
                          {order.invoices.length > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-bold text-emerald-700">
                              🧾 Factura emitida: FA-{String(order.invoices[0].number).padStart(6, "0")}
                            </span>
                          ) : (
                            <CustomerRequestInvoiceButton
                              orderId={order.id}
                              orderReference={order.reference}
                              csrfToken={csrfToken}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Atención al Cliente y Contacto */}
            <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-slate-900">
                    <MessageCircle className="w-5 h-5 text-purple-600" />
                    <span>Atención al Cliente y Contacto ({conversations.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Envía una nueva consulta o continúa tus conversaciones con el equipo de Easy Shop
                  </p>
                </div>
              </div>

              <CustomerNewSupportThread
                csrfToken={csrfToken}
                orders={customerData.orders.map((o) => ({
                  id: o.id,
                  reference: o.reference,
                  createdAt: new Date(o.createdAt).toLocaleDateString("es-ES"),
                }))}
              />

              {conversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                  Todavía no tienes conversaciones abiertas. Usa el botón de arriba para escribirnos directamente.
                </div>
              ) : (
                <div className="space-y-4">
                  {conversations.map((thread) => {
                    const statusLabel =
                      thread.status === "closed"
                        ? "Cerrada"
                        : thread.status === "pending2"
                        ? "Pendiente de respuesta"
                        : thread.status === "pending1"
                        ? "Pendiente de tu respuesta"
                        : "Abierta";
                    return (
                      <div
                        key={thread.id}
                        className="rounded-2xl border border-slate-200 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-100 text-purple-800">
                              {statusLabel}
                            </span>
                            {thread.order && (
                              <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                Pedido {thread.order.reference}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {new Date(thread.updatedAt).toLocaleString("es-ES")}
                          </span>
                        </div>

                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {thread.messages.map((m) => {
                            const isStaff = m.authorType === "STAFF";
                            return (
                              <div
                                key={m.id}
                                className={`flex ${isStaff ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-wrap ${
                                    isStaff
                                      ? "bg-purple-700 text-white rounded-br-sm"
                                      : "bg-slate-100 text-slate-800 rounded-bl-sm"
                                  }`}
                                >
                                  <div
                                    className={`text-[9px] font-extrabold uppercase tracking-wider mb-1 ${
                                      isStaff ? "text-purple-200" : "text-slate-400"
                                    }`}
                                  >
                                    {isStaff ? "Easy Shop" : "Tú"}
                                  </div>
                                  {m.body}
                                  <div
                                    className={`text-[9px] mt-1 ${
                                      isStaff ? "text-purple-200/80" : "text-slate-400"
                                    }`}
                                  >
                                    {new Date(m.createdAt).toLocaleString("es-ES")}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {thread.status !== "closed" && (
                          <CustomerCrmReply threadId={thread.id} csrfToken={csrfToken} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Saved Addresses (Add / Edit / Delete) */}
            <CustomerAddressesSection
              addresses={customerData.addresses.map((a) => ({
                id: a.id,
                alias: a.alias,
                firstName: a.firstName,
                lastName: a.lastName,
                address1: a.address1,
                address2: a.address2,
                postcode: a.postcode,
                city: a.city,
                stateName: a.stateName,
                countryName: a.countryName,
                phoneMobile: a.phoneMobile,
                phone: a.phone,
                dni: a.dni,
              }))}
              customer={{
                id: customerData.id,
                firstName: customerData.firstName,
                lastName: customerData.lastName,
                email: customerData.email,
                company: customerData.company,
                newsletter: customerData.newsletter,
              }}
              csrfToken={csrfToken}
            />

            {/* Account Deletion */}
            <CustomerDeleteAccountSection csrfToken={csrfToken} />
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
