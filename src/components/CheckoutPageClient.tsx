"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCart } from "./CartContext";
import { PayPalCheckoutButtons } from "./PayPalCheckoutButtons";
import { SHIPPING_COUNTRIES, ES_PROVINCE_BY_PREFIX } from "@/lib/countries";
import {
  trackAddPaymentInfo,
  trackAddShippingInfo,
  trackBeginCheckout,
  trackPurchase,
  type DataLayerItem,
} from "@/lib/analytics";
import {
  Check,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
  ArrowLeft,
} from "lucide-react";

export function CheckoutPageClient({ csrfToken }: { csrfToken: string }) {
  const { items, removeItem, updateQty, clearCart, totalItems, totalPriceTaxIncl, promotions, promotionHints, promoDiscountIncl } = useCart();

  const [step, setStep] = useState<"details" | "payment" | "success">("details");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loadingPayPal, setLoadingPayPal] = useState(false);

  const [orderConfirmedRef, setOrderConfirmedRef] = useState<string | null>(null);
  const [orderConfirmedInvoice, setOrderConfirmedInvoice] = useState<number | null>(null);
  const [orderConfirmedTotal, setOrderConfirmedTotal] = useState<number | null>(null);
  const [orderConfirmedEmail, setOrderConfirmedEmail] = useState<string>("");

  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{
    code: string;
    name: string;
    discountIncl: number;
    totalIncl: number;
    note?: string | null;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [customerForm, setCustomerForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    dni: "",
    address1: "",
    postcode: "",
    city: "",
    state: "",
    country: "España",
  });

  const selectedCountry =
    SHIPPING_COUNTRIES.find((c) => c.name === customerForm.country) ||
    SHIPPING_COUNTRIES[0];

  const cartKey = items.map((i) => `${i.productId}:${i.variantId ?? 0}:${i.quantity}`).join("|");

  async function applyCoupon(code: string, silent = false) {
    if (!code.trim() || items.length === 0) return;
    setCouponLoading(true);
    if (!silent) setCouponError(null);
    try {
      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          code: code.trim(),
          email: customerForm.email || "",
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCoupon(null);
        setCouponError(data?.error || "Código no válido.");
        return;
      }
      setCoupon({
        code: data.code,
        name: data.name,
        discountIncl: data.discountIncl,
        totalIncl: data.totalIncl,
        note: data.note ?? null,
      });
      setCouponError(null);
      setCouponInput(data.code);
    } catch {
      setCouponError("No se pudo comprobar el código.");
    } finally {
      setCouponLoading(false);
    }
  }

  useEffect(() => {
    if (coupon && items.length) void applyCoupon(coupon.code, true);
    if (!items.length) setCoupon(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);

  const SHIPPING_COST = 6;
  // el cupón ya viene calculado por el servidor sobre los precios con promociones
  const payableTotal = coupon ? coupon.totalIncl : totalPriceTaxIncl - promoDiscountIncl + SHIPPING_COST;
  const beginCheckoutTrackedRef = useRef(false);

  const toAnalyticsItems = (): DataLayerItem[] =>
    items.map((i) => ({
      item_id: i.sku || String(i.productId),
      item_name: i.name,
      ...(i.variantLabel ? { item_variant: i.variantLabel } : {}),
      price: i.unitPriceTaxIncl,
      quantity: i.quantity,
    }));

  useEffect(() => {
    if (!beginCheckoutTrackedRef.current && items.length > 0 && step === "details") {
      beginCheckoutTrackedRef.current = true;
      trackBeginCheckout(toAnalyticsItems(), payableTotal, coupon?.code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, step]);

  const cartItemsPayload = () =>
    items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      quantity: i.quantity,
    }));

  function handleContinueToPayment(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    const digitsPhone = customerForm.phone.replace(/\D/g, "");
    if (digitsPhone.length < 9) {
      setStatusMessage("Introduce un número de teléfono móvil válido (mínimo 9 dígitos) para el transportista.");
      return;
    }
    if (customerForm.country === "España") {
      const zip = customerForm.postcode.trim();
      const provByZip = ES_PROVINCE_BY_PREFIX[zip.slice(0, 2)];
      if (!/^\d{5}$/.test(zip) || !provByZip) {
        setStatusMessage("Introduce un código postal español válido de 5 dígitos (ej. 28001).");
        return;
      }
      if (customerForm.state !== provByZip) {
        setCustomerForm((prev) => ({ ...prev, state: provByZip }));
      }
      if (["35", "38", "51", "52"].includes(zip.slice(0, 2)) && customerForm.dni.trim().length < 7) {
        setStatusMessage("Para envíos a Canarias, Ceuta o Melilla es obligatorio indicar el DNI / NIE / NIF para aduanas.");
        return;
      }
    }
    trackAddShippingInfo(
      toAnalyticsItems(),
      payableTotal,
      "Envío estándar gratuito",
      coupon?.code
    );
    setStep("payment");
  }

  async function createPayPalOrder(): Promise<string> {
    setStatusMessage(null);
    trackAddPaymentInfo(toAnalyticsItems(), payableTotal, "PayPal", coupon?.code);
    const createRes = await fetch("/api/paypal/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csrfToken,
        couponCode: coupon?.code,
        email: customerForm.email || undefined,
        items: cartItemsPayload(),
      }),
    });
    const createData = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      if (createData?.couponError) {
        setCoupon(null);
        setCouponError(createData.error);
      }
      const msg = createData?.couponError
        ? `Cupón no aplicado: ${createData.error}`
        : createData?.error || "No se pudo iniciar el pago.";
      setStatusMessage(msg);
      throw new Error(msg);
    }
    return createData.paypalOrderId as string;
  }

  async function capturePayPalOrder(paypalOrderId: string) {
    setLoadingPayPal(true);
    setStatusMessage(null);
    try {
      const captureRes = await fetch("/api/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          paypalOrderId,
          couponCode: coupon?.code,
          customer: customerForm,
          items: cartItemsPayload(),
        }),
      });
      const captureData = await captureRes.json().catch(() => ({}));
      if (!captureRes.ok) {
        setStatusMessage(captureData?.error || "No se pudo completar el pago en PayPal.");
        return;
      }
      trackPurchase({
        transactionId: captureData.reference || paypalOrderId,
        value: payableTotal,
        shipping: 0,
        coupon: coupon?.code,
        items: toAnalyticsItems(),
      });
      setOrderConfirmedRef(captureData.reference);
      setOrderConfirmedInvoice(
        typeof captureData.invoiceNumber === "number" ? captureData.invoiceNumber : null
      );
      setOrderConfirmedTotal(payableTotal);
      setOrderConfirmedEmail(customerForm.email);
      setStep("success");
      setCoupon(null);
      setCouponInput("");
      clearCart();
    } catch {
      setStatusMessage("Error de conexión al confirmar el pago.");
    } finally {
      setLoadingPayPal(false);
    }
  }

  if (step === "success") {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 shadow-sm text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
          <Check className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-black text-slate-900">¡Pedido Confirmado!</h1>
          <p className="text-sm text-slate-500">
            Tu pago se ha procesado correctamente y ya estamos preparando tu pedido.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-semibold">Referencia del pedido</span>
            <span className="font-mono font-black text-slate-900">{orderConfirmedRef}</span>
          </div>
          {orderConfirmedInvoice && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold">Factura</span>
              <span className="font-bold text-slate-900">
                FA-{String(orderConfirmedInvoice).padStart(6, "0")}
              </span>
            </div>
          )}
          {orderConfirmedTotal !== null && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold">Total pagado</span>
              <span className="font-black text-brand-600">{orderConfirmedTotal.toFixed(2)} €</span>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-purple-50 border border-purple-100 p-3.5 text-xs text-purple-900 flex items-start gap-2 text-left">
          <Mail className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
          <span>
            Hemos enviado la confirmación de tu compra a{" "}
            <strong>{orderConfirmedEmail || "tu correo"}</strong>. Podrás descargar tu factura desde
            Mi Cuenta.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Link
            href="/mi-cuenta"
            className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl text-xs transition"
          >
            Ver mis pedidos y facturas →
          </Link>
          <Link
            href="/"
            className="flex-1 border border-slate-300 text-slate-700 font-bold py-3 rounded-xl text-xs hover:bg-slate-50 transition"
          >
            Seguir comprando
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-10 shadow-sm text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-black text-slate-900">Tu carrito está vacío</h1>
          <p className="text-sm text-slate-500">
            Añade algún juguete o figura del catálogo para continuar con el checkout.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white font-extrabold px-6 py-3 rounded-xl text-xs transition"
        >
          Explorar catálogo →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-600 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Seguir comprando</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
            Finalizar Compra
          </h1>
        </div>

        {/* Indicador de pasos */}
        <div className="flex items-center gap-2 text-xs font-bold">
          <span
            className={`px-3 py-1.5 rounded-full ${
              step === "details"
                ? "bg-brand-600 text-white"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            1. Envío y Facturación
          </span>
          <span className="text-slate-300">→</span>
          <span
            className={`px-3 py-1.5 rounded-full ${
              step === "payment"
                ? "bg-brand-600 text-white"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            2. Pago Seguro
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna izquierda: Datos de envío + Pago */}
        <div className="lg:col-span-7 space-y-6">
          {step === "details" ? (
            <form
              onSubmit={handleContinueToPayment}
              className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
            >
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-extrabold text-slate-900">
                  Datos de Envío y Facturación
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Recibirás la confirmación y el seguimiento de tu envío en tu correo.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Nombre *</label>
                  <input
                    required
                    value={customerForm.firstName}
                    onChange={(e) =>
                      setCustomerForm({ ...customerForm, firstName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Apellidos *</label>
                  <input
                    required
                    value={customerForm.lastName}
                    onChange={(e) =>
                      setCustomerForm({ ...customerForm, lastName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">Email *</label>
                  <input
                    type="email"
                    required
                    value={customerForm.email}
                    onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Teléfono *</label>
                  <input
                    required
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    DNI / NIE / NIF <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    value={customerForm.dni}
                    onChange={(e) => setCustomerForm({ ...customerForm, dni: e.target.value })}
                    placeholder="Opcional"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Dirección de Entrega *
                  </label>
                  <input
                    required
                    value={customerForm.address1}
                    onChange={(e) =>
                      setCustomerForm({ ...customerForm, address1: e.target.value })
                    }
                    placeholder="Calle, número, piso, puerta..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">País *</label>
                  <select
                    required
                    value={customerForm.country}
                    onChange={(e) =>
                      setCustomerForm({
                        ...customerForm,
                        country: e.target.value,
                        state: "",
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  >
                    {SHIPPING_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {selectedCountry.statesLabel || "Provincia / Estado"} *
                  </label>
                  {selectedCountry.states && selectedCountry.states.length > 0 ? (
                    <select
                      required
                      value={customerForm.state}
                      onChange={(e) =>
                        setCustomerForm({ ...customerForm, state: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                    >
                      <option value="">Selecciona {selectedCountry.statesLabel?.toLowerCase() || "opción"}...</option>
                      {selectedCountry.states.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={customerForm.state}
                      onChange={(e) =>
                        setCustomerForm({ ...customerForm, state: e.target.value })
                      }
                      placeholder={selectedCountry.statesLabel || "Provincia / Estado / Región"}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Código Postal *</label>
                  <input
                    required
                    value={customerForm.postcode}
                    onChange={(e) => {
                      const val = e.target.value;
                      const autoState =
                        customerForm.country === "España" && val.trim().length >= 2
                          ? ES_PROVINCE_BY_PREFIX[val.trim().slice(0, 2)] || customerForm.state
                          : customerForm.state;
                      setCustomerForm({ ...customerForm, postcode: val, state: autoState });
                    }}
                    placeholder={customerForm.country === "España" ? "5 dígitos (ej. 28001)" : ""}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Ciudad *</label>
                  <input
                    required
                    value={customerForm.city}
                    onChange={(e) => setCustomerForm({ ...customerForm, city: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              {statusMessage && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {statusMessage}
                </p>
              )}
              <button
                type="submit"
                className="w-full bg-brand-600 hover:bg-brand-700 text-white font-extrabold py-3.5 rounded-xl text-sm shadow-md transition"
              >
                Continuar al pago →
              </button>
            </form>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="text-xs space-y-1">
                  <p className="font-extrabold text-slate-900 uppercase tracking-wider">
                    Enviar a
                  </p>
                  <p className="text-slate-700 font-semibold">
                    {customerForm.firstName} {customerForm.lastName}
                    {customerForm.dni.trim() ? ` (${customerForm.dni.trim()})` : ""}
                  </p>
                  <p className="text-slate-500">
                    {customerForm.address1}, {customerForm.postcode} {customerForm.city}
                    {customerForm.state ? `, ${customerForm.state}` : ""} ({customerForm.country}) ·{" "}
                    {customerForm.phone}
                  </p>
                  <p className="text-slate-500">{customerForm.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("details")}
                  className="text-xs font-bold text-brand-600 hover:underline shrink-0"
                >
                  Editar datos
                </button>
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-extrabold text-slate-900">
                  Método de Pago Seguro (Tarjeta o PayPal)
                </h2>
                {statusMessage && (
                  <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {statusMessage}
                  </p>
                )}
                {loadingPayPal && (
                  <p className="text-center text-xs font-semibold text-slate-600">
                    Confirmando el pago…
                  </p>
                )}
                <PayPalCheckoutButtons
                  createOrder={createPayPalOrder}
                  onApprove={capturePayPalOrder}
                  onError={(m) => setStatusMessage(m)}
                  disabled={loadingPayPal}
                />
              </div>
            </div>
          )}
        </div>

        {/* Columna derecha: Resumen del pedido */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                Resumen del Pedido ({totalItems})
              </h2>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                Envío Gratis
              </span>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={`${item.productId}-${item.variantId || 0}`}
                  className="flex items-center gap-3 p-3 rounded-2xl border border-slate-100 bg-slate-50/70"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/producto/${item.slug}`}
                      className="text-xs font-bold text-slate-900 hover:text-brand-600 line-clamp-2"
                    >
                      {item.name}
                    </Link>
                    {item.variantLabel && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.variantLabel}</p>
                    )}
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(item.productId, item.variantId, item.quantity - 1)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-300 text-xs font-bold"
                        >
                          -
                        </button>
                        <span className="text-xs font-bold px-1">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.productId, item.variantId, item.quantity + 1)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-300 text-xs font-bold"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-xs font-black text-slate-900">
                        {(item.unitPriceTaxIncl * item.quantity).toFixed(2)} €
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId, item.variantId)}
                    className="text-slate-400 hover:text-red-600 p-1 shrink-0"
                    aria-label="Quitar producto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Cupón */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              {coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      <strong>{coupon.code}</strong> · {coupon.name}
                      {coupon.note && <span className="block text-[11px] text-emerald-700/80">{coupon.note}</span>}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCoupon(null);
                      setCouponInput("");
                      setCouponError(null);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-red-600"
                  >
                    <span>Quitar</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void applyCoupon(couponInput);
                  }}
                  className="space-y-1.5"
                >
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Código descuento (ej. MENOS-5)"
                      maxLength={40}
                      autoComplete="off"
                      className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase placeholder:normal-case"
                    />
                    <button
                      type="submit"
                      disabled={couponLoading || !couponInput.trim()}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {couponLoading ? "…" : "Aplicar"}
                    </button>
                  </div>
                  {couponError && (
                    <p className="text-[11px] font-semibold text-red-600">{couponError}</p>
                  )}
                </form>
              )}
            </div>

            {/* Totales */}
            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal productos</span>
                <span>{totalPriceTaxIncl.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Gastos de transporte</span>
                <span>{SHIPPING_COST.toFixed(2)} €</span>
              </div>
              {promotions.map((p) => (
                <div key={p.id} className="flex justify-between text-emerald-700 font-semibold">
                  <span>{p.label} ({p.units} uds.)</span>
                  <span>-{p.discountIncl.toFixed(2)} €</span>
                </div>
              ))}
              {promotionHints.map((h) => (
                <div key={h.id} className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2 py-1.5 text-[11px] font-semibold">
                  🚗 Añade {h.need} {h.need === 1 ? "coche" : "coches"} más de Cars y llévate un {h.percent}% en todos ({h.label})
                </div>
              ))}
              {coupon && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Descuento ({coupon.code})</span>
                  <span>-{coupon.discountIncl.toFixed(2)} €</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm font-black text-slate-900">
                <span>Total (IVA 21% incl.)</span>
                <span className="text-xl text-brand-600">{payableTotal.toFixed(2)} €</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Pago cifrado SSL a través de PayPal o tarjeta bancaria</span>
            </div>
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Envío con número de seguimiento incluido (6,00 €)</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0" />
              <span>Garantía de entrega y reembolso</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

