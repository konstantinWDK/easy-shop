"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { adminUrl } from "@/lib/urls";
import type { AeFormattedAddress, AeOrderCostEstimate, AeProductVariant } from "@/lib/aliexpress";

interface AeDraftProduct {
  key: string;
  url: string;
  hintName?: string;
  hintQty?: number;
  hintVariant?: string;
  title: string;
  variants: AeProductVariant[];
  selections: Record<string, number>;
  loading: boolean;
}

interface StateOption {
  id: number;
  name: string;
  sendEmail?: boolean;
  emailSubject?: string | null;
  emailBody?: string | null;
}

export interface AliOrderProductItem {
  name: string;
  aeProductId: string | null;
  sourceUrl: string | null;
  quantity: number;
  variantLabel?: string;
}

function fillTemplatePreview(text: string, vars: Record<string, string>): string {
  return text
    .split("\n")
    .filter((line) => {
      const keys = Array.from(line.matchAll(/\{([a-z_]+)\}/g)).map((m) => m[1]);
      return !keys.some((k) => k in vars && !vars[k]) && !keys.some((k) => !(k in vars));
    })
    .join("\n")
    .replace(/\{([a-z_]+)\}/g, (_, k: string) => vars[k] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function AdminOrderActions({
  orderId,
  csrfToken,
  states,
  currentStateId,
  shippingNumber,
  invoiceId,
  invoiceNumber,
  showNotify = false,
  baseOrderVars = {},
  supplierOrderId,
  supplierCarrier,
  supplierTrackingNumber,
  supplierTrackingUrl,
  autoTrackingNotify = false,
  trackingNotifiedAt = null,
  aliAddress,
  aliProducts = [],
}: {
  orderId: number;
  csrfToken: string;
  states: StateOption[];
  currentStateId: number | null;
  shippingNumber: string | null;
  invoiceId: number | null;
  invoiceNumber: number | null;
  /** Muestra la casilla opcional "Enviar email al cliente" (desmarcada por defecto). */
  showNotify?: boolean;
  baseOrderVars?: Record<string, string>;
  supplierOrderId?: string | null;
  supplierCarrier?: string | null;
  supplierTrackingNumber?: string | null;
  supplierTrackingUrl?: string | null;
  autoTrackingNotify?: boolean;
  trackingNotifiedAt?: string | null;
  aliAddress?: AeFormattedAddress | null;
  aliProducts?: AliOrderProductItem[];
}) {
  const router = useRouter();
  const [stateId, setStateId] = useState(currentStateId ? String(currentStateId) : "");
  const [tracking, setTracking] = useState(shippingNumber || "");
  const [notify, setNotify] = useState(false);
  const [loading, setLoading] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [placingAeOrder, setPlacingAeOrder] = useState(false);
  const [calculatingCost, setCalculatingCost] = useState(false);
  const [costEstimate, setCostEstimate] = useState<AeOrderCostEstimate | null>(null);
  const [copiedField, setCopiedField] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [aliOrderId, setAliOrderId] = useState(supplierOrderId || "");
  const [aliCarrier, setAliCarrier] = useState(supplierCarrier || "");
  const [aliTracking, setAliTracking] = useState(supplierTrackingNumber || "");
  const [aliTrackingUrl, setAliTrackingUrl] = useState(supplierTrackingUrl || "");
  const [syncingTracking, setSyncingTracking] = useState(false);
  const [trackingNotice, setTrackingNotice] = useState("");
  const [autoNotify, setAutoNotify] = useState(Boolean(autoTrackingNotify));
  const [notifiedAt, setNotifiedAt] = useState<string | null>(trackingNotifiedAt || null);
  const [savingAutoNotify, setSavingAutoNotify] = useState(false);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [replaceNewId, setReplaceNewId] = useState("");
  const [replaceReason, setReplaceReason] = useState("Pedido anterior extraviado/perdido en tránsito. Se realiza nuevo pedido de reemplazo.");
  const [replaceNotifyAgents, setReplaceNotifyAgents] = useState(true);
  const [replacing, setReplacing] = useState(false);

  async function handleReplaceOrder() {
    if (!replaceNewId.trim()) {
      setError("Debes indicar el ID o enlace del nuevo pedido de AliExpress.");
      return;
    }
    setReplacing(true);
    setError("");
    setMessage("");
    setTrackingNotice("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "replace_order",
          orderId,
          newAliOrderId: replaceNewId.trim(),
          reason: replaceReason.trim() || undefined,
          notifyAgents: replaceNotifyAgents,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error al sustituir el pedido de AliExpress.");
      setAliOrderId(replaceNewId.trim());
      setTrackingNotice(data.message || "✓ Pedido de reemplazo registrado con éxito.");
      setShowReplaceModal(false);
      setReplaceNewId("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReplacing(false);
    }
  }

  async function handleToggleAutoNotify(checked: boolean) {
    setAutoNotify(checked);
    setSavingAutoNotify(true);
    setError("");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          orderId,
          autoTrackingNotify: checked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar la automatización.");
        setAutoNotify(!checked);
      } else {
        if (checked && aliOrderId.trim()) {
          void syncAliExpressTracking(false);
        }
      }
    } catch {
      setError("Error de red.");
      setAutoNotify(!checked);
    } finally {
      setSavingAutoNotify(false);
    }
  }

  // Lista de productos de AliExpress (pre-rellenada con los productos de la tienda que tengan sourceUrl)
  const [aeDrafts, setAeDrafts] = useState<AeDraftProduct[]>(() => {
    const byUrl = new Map<string, AeDraftProduct>();
    for (let i = 0; i < aliProducts.length; i++) {
      const p = aliProducts[i];
      const u = (p.sourceUrl || "").trim();
      if (!u) continue;
      const existing = byUrl.get(u);
      if (existing) {
        existing.hintQty = (existing.hintQty || 0) + (p.quantity || 0);
        if (p.variantLabel) {
          existing.hintVariant = existing.hintVariant ? `${existing.hintVariant}; ${p.variantLabel}` : p.variantLabel;
        }
      } else {
        byUrl.set(u, {
          key: `init-${i}`,
          url: u,
          hintName: p.name,
          hintQty: p.quantity || 1,
          hintVariant: p.variantLabel,
          title: "",
          variants: [],
          selections: {},
          loading: false,
        });
      }
    }
    const list = Array.from(byUrl.values());
    if (list.length > 0) return list;
    return [
      {
        key: "init-0",
        url: "",
        hintName: aliProducts[0]?.name,
        hintQty: aliProducts.reduce((acc, p) => acc + (p.quantity || 0), 0) || 1,
        hintVariant: aliProducts[0]?.variantLabel,
        title: "",
        variants: [],
        selections: {},
        loading: false,
      },
    ];
  });

  const storeUnits = aliProducts.reduce((acc, p) => acc + (p.quantity || 0), 0);

  // Resumen en vivo de todas las opciones seleccionadas entre todos los productos
  const selectedSummary = aeDrafts.reduce(
    (acc, d) => {
      const entries = Object.entries(d.selections).filter(([, q]) => q > 0);
      for (const [skuAttr, qty] of entries) {
        const v = d.variants.find((x) => x.skuAttr === skuAttr);
        acc.units += qty;
        acc.options += 1;
        acc.productsSubtotal += (v ? Number(v.price || 0) : 0) * qty;
      }
      return acc;
    },
    { units: 0, options: 0, productsSubtotal: 0 }
  );

  function addAeDraft() {
    setCostEstimate(null);
    setAeDrafts((prev) => [
      ...prev,
      {
        key: `ae-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: "",
        title: "",
        variants: [],
        selections: {},
        loading: false,
      },
    ]);
  }

  function removeAeDraft(key: string) {
    setCostEstimate(null);
    setAeDrafts((prev) => (prev.length > 1 ? prev.filter((d) => d.key !== key) : prev));
  }

  function updateAeDraftUrl(key: string, url: string) {
    setCostEstimate(null);
    setAeDrafts((prev) =>
      prev.map((d) => (d.key === key ? { ...d, url, variants: [], selections: {}, title: "" } : d))
    );
  }

  function toggleAeVariant(key: string, skuAttr: string) {
    setCostEstimate(null);
    setAeDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== key) return d;
        const next = { ...d.selections };
        if (next[skuAttr]) delete next[skuAttr];
        else next[skuAttr] = 1;
        return { ...d, selections: next };
      })
    );
  }

  function setAeVariantQty(key: string, skuAttr: string, qty: number) {
    setCostEstimate(null);
    setAeDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== key) return d;
        const next = { ...d.selections };
        if (!Number.isFinite(qty) || qty < 1) delete next[skuAttr];
        else next[skuAttr] = Math.min(999, Math.floor(qty));
        return { ...d, selections: next };
      })
    );
  }

  // Campos de dirección editables para enviar a AliExpress
  const [addrContact, setAddrContact] = useState(aliAddress?.contact_person || "");
  const [addrPhone, setAddrPhone] = useState(aliAddress?.mobile_no || "");
  const [addrStreet, setAddrStreet] = useState(aliAddress?.address || "");
  const [addrStreet2, setAddrStreet2] = useState(aliAddress?.address2 || "");
  const [addrZip, setAddrZip] = useState(aliAddress?.zip || "");
  const [addrCity, setAddrCity] = useState(aliAddress?.city || "");
  const [addrProvince, setAddrProvince] = useState(aliAddress?.province || "");
  const [addrCpf, setAddrCpf] = useState(aliAddress?.cpf || "");

  function copyText(label: string, val: string) {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(""), 1800);
  }

  async function loadAeProductVariants(key: string) {
    const target = aeDrafts.find((d) => d.key === key);
    if (!target || !target.url.trim()) {
      setError("Pega primero el enlace del producto de AliExpress.");
      return;
    }
    setAeDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, loading: true } : d)));
    setCostEstimate(null);
    setError("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "preview_product", url: target.url.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.product) {
        setError(data?.error || "No se pudo cargar el producto desde AliExpress.");
        return;
      }
      const vars: AeProductVariant[] = (data.product.variants || []).filter((v: AeProductVariant) => v.available);
      const defaultQty = Math.max(1, target.hintQty || storeUnits || 1);
      setAeDrafts((prev) =>
        prev.map((d) =>
          d.key === key
            ? {
                ...d,
                title: data.product.title || "",
                variants: vars,
                selections: vars.length === 1 ? { [vars[0].skuAttr]: defaultQty } : {},
              }
            : d
        )
      );
    } catch {
      setError("Error de red consultando el producto en AliExpress.");
    } finally {
      setAeDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, loading: false } : d)));
    }
  }

  function buildProductsPayload() {
    return aeDrafts
      .map((d) => {
        const entries = Object.entries(d.selections).filter(([, q]) => q > 0);
        if (!d.url.trim() || !entries.length) return null;
        return {
          url: d.url.trim(),
          selections: entries.map(([skuAttr, quantity]) => ({ skuAttr, quantity })),
        };
      })
      .filter((x): x is { url: string; selections: Array<{ skuAttr: string; quantity: number }> } => x !== null);
  }

  async function calculateAeCost() {
    const productsPayload = buildProductsPayload();
    if (!productsPayload.length) {
      setError("Carga al menos un producto y selecciona sus opciones para calcular el coste.");
      return;
    }
    setCalculatingCost(true);
    setError("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "calculate_cost",
          country: aliAddress?.country || "ES",
          products: productsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.estimate) {
        setError(data?.error || "No se pudo calcular el coste en AliExpress.");
        return;
      }
      setCostEstimate(data.estimate);
    } catch {
      setError("Error de red calculando el coste en AliExpress.");
    } finally {
      setCalculatingCost(false);
    }
  }

  async function placeOrderInAliExpress() {
    const productsPayload = buildProductsPayload();
    const hasLoadedWithoutSelection = aeDrafts.some(
      (d) => d.variants.length > 0 && Object.values(d.selections).every((q) => !q || q < 1)
    );
    if (hasLoadedWithoutSelection) {
      setError("Selecciona al menos una opción / modelo en cada producto cargado (o quita los que no vayas a pedir).");
      return;
    }
    if (!productsPayload.length && !aliProducts.some((p) => Boolean(p.aeProductId))) {
      setError("Indica el enlace del producto y selecciona sus opciones antes de realizar el pedido.");
      return;
    }
    const selectionSummary = aeDrafts
      .flatMap((d, idx) =>
        Object.entries(d.selections)
          .filter(([, q]) => q > 0)
          .map(([sku, q]) => {
            const v = d.variants.find((x) => x.skuAttr === sku);
            const titleShort = d.title ? d.title.slice(0, 35) : `Producto ${idx + 1}`;
            return `  • ${q} × [${titleShort}] ${v ? v.attributes.map((a) => a.value).join(" / ") : sku}`;
          })
      )
      .join("\n");
    const costLine = costEstimate
      ? `\n\nCoste estimado AliExpress: ${costEstimate.grandTotal.toFixed(2)} € (productos ${costEstimate.productsTotal.toFixed(2)} € + envío ${costEstimate.shippingTotal.toFixed(2)} €)`
      : selectedSummary.productsSubtotal > 0
      ? `\n\nSubtotal productos: ${selectedSummary.productsSubtotal.toFixed(2)} € (+ envío)`
      : "";
    if (
      !confirm(
        `${selectionSummary ? `Productos y opciones:\n${selectionSummary}` : ""}${costLine}\n\n¿Realizar el pedido en AliExpress para «${addrContact}» (${addrStreet}, ${addrZip} ${addrCity}, ${addrProvince})?`
      )
    ) {
      return;
    }
    setPlacingAeOrder(true);
    setError("");
    setMessage("");
    setTrackingNotice("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "place_order",
          orderId,
          products: productsPayload.length ? productsPayload : undefined,
          addressOverride: {
            contact_person: addrContact.trim(),
            mobile_no: addrPhone.trim(),
            address: addrStreet.trim(),
            address2: addrStreet2.trim() || undefined,
            zip: addrZip.trim(),
            city: addrCity.trim(),
            province: addrProvince.trim(),
            cpf: addrCpf.trim() || undefined,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo crear el pedido en AliExpress.");
        return;
      }
      if (data?.supplierOrderId) {
        setAliOrderId(data.supplierOrderId);
        setTrackingNotice(
          `✓ Pedido creado en AliExpress (ID: ${data.supplierOrderId}). Cuando el vendedor envíe el paquete, pulsa «Comprobar seguimiento».`
        );
        router.refresh();
      }
    } catch {
      setError("Error de red al conectar con AliExpress.");
    } finally {
      setPlacingAeOrder(false);
    }
  }

  async function syncAliExpressTracking(sendEmailNow = false) {
    setSyncingTracking(true);
    setError("");
    setMessage("");
    setTrackingNotice("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "sync_tracking",
          orderId,
          aliOrderId: aliOrderId.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo consultar el seguimiento en AliExpress.");
        return;
      }
      if (data?.aliOrderId) {
        setAliOrderId(data.aliOrderId);
      }
      if (data?.nextStateId) {
        setStateId(String(data.nextStateId));
      }
      if (data?.trackingNotifiedAt) {
        setNotifiedAt(data.trackingNotifiedAt);
      }

      const tr = data?.tracking;
      if (!tr?.trackingId) {
        setTrackingNotice(
          data?.message ||
            `✓ Pedido conectado con AliExpress (${data?.aliOrderId || aliOrderId.trim()}). Estado actual: ${data?.statusLabel || "Esperando envío del vendedor"}. Cuando el vendedor envíe el paquete, pulsa «🔄 Actualizar seguimiento» para traer el código.`
        );
        router.refresh();
        return;
      }
      if (tr?.trackingId) {
        const firstTrack = tr.firstTrackingId || tr.trackingId;
        setTracking(firstTrack);
        setAliTracking(tr.trackingId);
        if (tr.carrierName) setAliCarrier(tr.carrierName);
        if (tr.trackingUrl) setAliTrackingUrl(tr.trackingUrl);

        const shippedState = states.find((s) => /enviado/i.test(s.name));
        const nextStateId = shippedState ? String(shippedState.id) : stateId;
        if (shippedState) setStateId(nextStateId);

        const eventText = data?.latestEvent ? ` · Último estado: ${data.latestEvent}` : "";

        if (sendEmailNow && shippedState) {
          const saveRes = await fetch("/api/admin/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              csrfToken,
              orderId,
              stateId: shippedState.id,
              shippingNumber: firstTrack,
              notifyCustomer: true,
              supplierOrderId: aliOrderId.trim() || undefined,
              supplierCarrier: tr.carrierName || aliCarrier.trim() || undefined,
              supplierTrackingNumber: tr.trackingId,
              supplierTrackingUrl: tr.trackingUrl || aliTrackingUrl.trim() || undefined,
            }),
          });
          const saveData = await saveRes.json();
          if (saveRes.ok && saveData?.emailSent) {
            setTrackingNotice(
              `✓ Seguimiento ${tr.trackingId} obtenido de AliExpress, estado cambiado a «Enviado» y email enviado al cliente ✓`
            );
          } else {
            setTrackingNotice(
              `✓ Seguimiento ${tr.trackingId} guardado, pero hubo un problema enviando el email: ${saveData?.error || "revisa SMTP"}`
            );
          }
        } else {
          setTrackingNotice(
            `✓ Código de seguimiento disponible en AliExpress: ${tr.trackingId}${tr.carrierName ? ` (${tr.carrierName})` : ""}${eventText}. Se ha insertado en la plantilla abajo (revisa la vista previa antes de enviarlo).`
          );
        }
        router.refresh();
      }
    } catch {
      setError("Error de red consultando AliExpress.");
    } finally {
      setSyncingTracking(false);
    }
  }

  async function saveOrder() {
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          orderId,
          stateId: stateId ? Number(stateId) : undefined,
          shippingNumber: tracking.trim() || undefined,
          notifyCustomer: notify,
          supplierOrderId: aliOrderId.trim() || undefined,
          supplierCarrier: aliCarrier.trim() || undefined,
          supplierTrackingNumber: aliTracking.trim() || undefined,
          supplierTrackingUrl: aliTrackingUrl.trim() || undefined,
          autoTrackingNotify: autoNotify,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar.");
        return;
      }
      setMessage(data?.emailSent ? "Guardado y cliente avisado ✓" : "Guardado (sin enviar email) ✓");
      router.refresh();
    } catch {
      setError("Error de red.");
    } finally {
      setLoading(false);
    }
  }

  async function generateInvoice() {
    setInvoiceLoading(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/admin/invoices/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, orderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo generar la factura.");
        return;
      }
      router.refresh();
    } catch {
      setError("Error de red.");
    } finally {
      setInvoiceLoading(false);
    }
  }

  const selectedState = states.find((s) => String(s.id) === stateId) || null;
  const trimmedTracking = tracking.trim();
  const trimmedAliUrl = aliTrackingUrl.trim();
  const liveTrackingUrl = trimmedAliUrl
    ? trimmedAliUrl
    : trimmedTracking
      ? `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(trimmedTracking)}&otherMailNoList=`
      : "";
  const track17Url = trimmedTracking
    ? `https://t.17track.net/es#nums=${encodeURIComponent(trimmedTracking)}`
    : "";
  const liveVars: Record<string, string> = {
    ...baseOrderVars,
    state_name: selectedState?.name || baseOrderVars.state_name || "",
    shipping_number: trimmedTracking,
    tracking_url: liveTrackingUrl,
  };
  const previewSubject = selectedState
    ? selectedState.emailBody
      ? fillTemplatePreview(
          selectedState.emailSubject || `{shop_name}: ${selectedState.name} – pedido {order_name}`,
          liveVars
        )
      : `Actualización de tu pedido ${baseOrderVars.order_name || ""}: ${selectedState.name}`
    : "";
  const previewBody = selectedState
    ? selectedState.emailBody
      ? fillTemplatePreview(selectedState.emailBody, liveVars)
      : `Hola ${baseOrderVars.firstname || ""}, tu pedido ${baseOrderVars.order_name || ""} ha pasado al estado: ${selectedState.name}.${trimmedTracking ? `\nNº de seguimiento: ${trimmedTracking}` : ""}`
    : "";
  const templateNeedsTracking = Boolean(
    selectedState?.emailBody &&
      (/\{tracking_url\}/.test(selectedState.emailBody) || /\{shipping_number\}/.test(selectedState.emailBody)) &&
      !liveTrackingUrl &&
      !trimmedTracking
  );

  return (
    <div className="space-y-1.5 min-w-[190px]">
      {/* Check de automatización AliExpress */}
      <div
        className={`rounded-xl border p-2.5 transition ${
          autoNotify ? "border-indigo-300 bg-indigo-50/80 shadow-sm" : "border-slate-200 bg-slate-50"
        }`}
      >
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoNotify}
            onChange={(e) => void handleToggleAutoNotify(e.target.checked)}
            disabled={savingAutoNotify}
            className="mt-0.5 h-4 w-4 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
          />
          <div className="flex-1 text-[11px] leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-indigo-950">
                ⚡ Automatizar pedido con AliExpress
              </span>
              {savingAutoNotify && (
                <span className="text-[10px] text-indigo-500 animate-pulse font-medium">Guardando…</span>
              )}
            </div>
            <p className="text-slate-600 text-[10px] mt-1 leading-snug">
              • Al pagar en AliExpress: pasa automáticamente a <b>«Preparación en curso»</b>.<br />
              • En cuanto haya tracking: pasa automáticamente a <b>«Enviado»</b> y <b>envía el tracking al cliente</b> por email.
            </p>
            {notifiedAt ? (
              <span className="inline-block mt-1.5 text-[9px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full">
                ✓ Tracking enviado al cliente el {new Date(notifiedAt).toLocaleString("es-ES")}
              </span>
            ) : autoNotify ? (
              <span className="inline-block mt-1.5 text-[9px] font-semibold text-indigo-800 bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded-full">
                ⏳ Automatización activa: pendiente de pago / asignación de tracking
              </span>
            ) : null}
          </div>
        </label>
      </div>

      <div className="space-y-1 pt-0.5 rounded-xl border border-orange-200 bg-orange-50/40 p-2">
        <div className="flex items-center justify-between gap-1">
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-orange-800">
            🔗 Conectar Pedido AliExpress
          </label>
          {supplierOrderId && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Conectado ✓
            </span>
          )}
        </div>
        <p className="text-[10px] text-slate-500 leading-tight">
          Si compraste el producto manualmente en AliExpress, pega aquí el ID del pedido (o el enlace del pedido) para conectarlo y sincronizar su seguimiento:
        </p>
        <input
          value={aliOrderId}
          onChange={(e) => setAliOrderId(e.target.value)}
          placeholder="Pega 1 o varios IDs (ej: 3077713849205126, 3077713849225126) o URLs"
          className="w-full rounded-lg border border-orange-300 bg-white px-2 py-1 text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
        <p className="text-[10px] text-slate-500 leading-tight">
          💡 Puedes indicar varios IDs o enlaces separados por comas o espacio si el pedido incluye varios proveedores o compensación.
        </p>
        {aliOrderId.trim() && (
          <div className="space-y-1 pt-0.5">
            <button
              type="button"
              onClick={() => syncAliExpressTracking(false)}
              disabled={syncingTracking}
              className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition cursor-pointer shadow-sm"
            >
              {syncingTracking
                ? "Conectando con AliExpress…"
                : aliOrderId.trim() !== (supplierOrderId || "").trim()
                  ? "🔗 Conectar pedido de AliExpress y consultar seguimiento"
                  : "🔄 Actualizar estado y seguimiento (sin enviar email)"}
            </button>
            {showNotify && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("¿Obtener el código de seguimiento de AliExpress, pasar el pedido a «Enviado» y enviar el email con el enlace de seguimiento al cliente ahora?")) {
                    void syncAliExpressTracking(true);
                  }
                }}
                disabled={syncingTracking}
                className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition cursor-pointer"
              >
                📨 Obtener tracking y enviar al cliente
              </button>
            )}
          </div>
        )}
        {trackingNotice && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-300 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 leading-snug">
            {trackingNotice}
          </div>
        )}
  {supplierOrderId && (
          <div className="pt-1.5 border-t border-orange-200 mt-1">
            <button
              type="button"
              onClick={() => setShowReplaceModal(!showReplaceModal)}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-1.5 rounded-lg transition cursor-pointer"
            >
              <span>🔄</span> {showReplaceModal ? "Cerrar sustitución" : "Sustituir por nuevo pedido (ej: extraviado/perdido)"}
            </button>
            {showReplaceModal && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-2.5 space-y-2 mt-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-extrabold text-[10px] uppercase tracking-wider text-amber-950 flex items-center gap-1">
                    <span>⚠️</span> Registrar Pedido de Reemplazo
                  </p>
                  <span className="text-[9px] font-mono text-slate-500">
                    Actual: <span className="line-through">{supplierOrderId}</span>
                  </span>
                </div>
                <p className="text-[10px] text-amber-900 leading-tight">
                  El pedido anterior quedará tachado como extraviado y se vinculará el nuevo pedido para obtener su nuevo seguimiento.
                </p>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                    Nuevo ID o URL de pedido de AliExpress:
                  </label>
                  <input
                    value={replaceNewId}
                    onChange={(e) => setReplaceNewId(e.target.value)}
                    placeholder="Pega 1 o varios IDs (ej: 3077713849205126, 3077713849225126) o URLs"
                    className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-amber-800 leading-tight mt-0.5">
                    💡 Si el reenvío va en varios paquetes o proveedores distintos (ej: producto + compensación), pon ambos IDs separados por comas.
                  </p>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                    Motivo / Detalle:
                  </label>
                  <input
                    value={replaceReason}
                    onChange={(e) => setReplaceReason(e.target.value)}
                    placeholder="Ej: Pedido extraviado en tránsito"
                    className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <label className="flex items-start gap-1.5 text-[10px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceNotifyAgents}
                    onChange={(e) => setReplaceNotifyAgents(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <span>
                    <strong>Dejar nota interna para los agentes</strong> (para que sepan de la incidencia sin mencionar AliExpress).
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleReplaceOrder}
                  disabled={replacing || !replaceNewId.trim()}
                  className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[10px] font-extrabold px-3 py-2 rounded-lg transition shadow-sm cursor-pointer"
                >
                  {replacing ? "Procesando reemplazo…" : "Confirmar reemplazo y actualizar seguimiento"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {aliAddress && (
        <details
          open={!aliOrderId.trim()}
          className="mt-1 rounded-xl border border-orange-200 bg-orange-50/40 p-2 text-[11px]"
        >
          <summary className="text-[10px] font-extrabold text-orange-800 cursor-pointer select-none">
            🛒 Comprar en AliExpress con los datos del cliente
          </summary>
          <div className="mt-2 space-y-2 text-[10px] text-slate-700">
            {aliAddress.warnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-300 p-1.5 text-amber-900 font-semibold space-y-0.5">
                {aliAddress.warnings.map((w, idx) => (
                  <p key={idx}>⚠️ {w}</p>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-600">1. Datos de envío del usuario (para AliExpress):</label>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "all",
                      `${addrContact}\n${aliAddress.phone_country} ${addrPhone}\n${addrStreet}${addrStreet2 ? `, ${addrStreet2}` : ""}\n${addrZip} ${addrCity} (${addrProvince}, ${aliAddress.country})${addrCpf ? `\nDNI: ${addrCpf}` : ""}`
                    )
                  }
                  className="text-orange-700 font-bold hover:underline"
                >
                  {copiedField === "all" ? "✓ Copiado" : "📋 Copiar todo"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 bg-white rounded-lg border border-orange-100 p-1.5">
                <div className="col-span-2">
                  <span className="text-[9px] text-slate-400 block">Destinatario</span>
                  <input
                    value={addrContact}
                    onChange={(e) => setAddrContact(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400 block">Móvil ({aliAddress.phone_country})</span>
                  <input
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400 block">DNI / NIF</span>
                  <input
                    value={addrCpf}
                    onChange={(e) => setAddrCpf(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <span className="text-[9px] text-slate-400 block">Calle y número</span>
                  <input
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px]"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400 block">Código Postal</span>
                  <input
                    value={addrZip}
                    onChange={(e) => setAddrZip(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400 block">Ciudad</span>
                  <input
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px]"
                  />
                </div>
                <div className="col-span-2">
                  <span className="text-[9px] text-slate-400 block">Provincia oficial AliExpress ({aliAddress.country})</span>
                  <input
                    value={addrProvince}
                    onChange={(e) => setAddrProvince(e.target.value)}
                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-orange-800"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block font-bold text-slate-600">
                  2. Productos en AliExpress ({aeDrafts.length}):
                </label>
                <button
                  type="button"
                  onClick={addAeDraft}
                  className="text-[10px] font-bold text-orange-700 hover:text-orange-900 bg-orange-100 hover:bg-orange-200 px-2 py-0.5 rounded-md transition"
                >
                  + Añadir producto
                </button>
              </div>

              {aeDrafts.map((draft, draftIdx) => {
                const draftSelectedCount = Object.values(draft.selections).reduce((a, q) => a + (q > 0 ? q : 0), 0);
                return (
                  <div
                    key={draft.key}
                    className="rounded-lg border border-orange-200 bg-white p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-extrabold text-slate-700 truncate">
                        Producto {draftIdx + 1}
                        {draft.hintName ? ` · ${draft.hintName}` : ""}
                        {draft.hintQty ? ` (${draft.hintQty} ud.)` : ""}
                      </span>
                      {aeDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeAeDraft(draft.key)}
                          className="text-[10px] text-red-600 hover:text-red-800 font-bold shrink-0 px-1"
                          title="Quitar producto"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    {draft.hintVariant && (
                      <p className="text-[9px] text-slate-500">
                        Pedido cliente: <strong>{draft.hintVariant}</strong>
                      </p>
                    )}
                    <div className="flex gap-1">
                      <input
                        value={draft.url}
                        onChange={(e) => updateAeDraftUrl(draft.key, e.target.value)}
                        placeholder="https://es.aliexpress.com/item/....html"
                        className="flex-1 min-w-0 rounded-lg border border-orange-300 bg-white px-2 py-1 text-[10px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => loadAeProductVariants(draft.key)}
                        disabled={draft.loading || !draft.url.trim()}
                        className="shrink-0 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold px-2 py-1 rounded-lg"
                      >
                        {draft.loading ? "…" : "🔍 Ver opciones"}
                      </button>
                    </div>
                    {draft.title && (
                      <p className="text-[10px] font-semibold text-slate-600 truncate" title={draft.title}>
                        📦 {draft.title}
                      </p>
                    )}
                    {draft.variants.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        <p className="text-[9px] text-slate-500">
                          Elige opciones ({draft.variants.length} disp.) · Seleccionadas:{" "}
                          <strong className={draftSelectedCount > 0 ? "text-emerald-700" : "text-amber-700"}>
                            {draftSelectedCount} ud.
                          </strong>
                        </p>
                        <div className="grid grid-cols-3 gap-1 max-h-40 overflow-y-auto p-1 bg-slate-50/70 rounded-lg border border-orange-100">
                          {draft.variants.map((v) => {
                            const label = v.attributes.map((a) => a.value).join(" / ");
                            const qty = draft.selections[v.skuAttr] || 0;
                            const selected = qty > 0;
                            return (
                              <div
                                key={v.skuId}
                                role="button"
                                tabIndex={0}
                                onClick={() => toggleAeVariant(draft.key, v.skuAttr)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleAeVariant(draft.key, v.skuAttr);
                                  }
                                }}
                                className={`relative cursor-pointer p-1 rounded-lg border text-center transition bg-white ${
                                  selected
                                    ? "border-orange-600 bg-orange-50 ring-1 ring-orange-500"
                                    : "border-slate-200 hover:border-orange-300"
                                }`}
                              >
                                {v.image && (
                                  <img
                                    src={v.image}
                                    alt={label}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-11 object-contain rounded bg-white"
                                  />
                                )}
                                <span className="block font-bold truncate mt-0.5">{label}</span>
                                <span className="block text-[9px] text-emerald-700 font-bold">{v.price} €</span>
                                {selected && (
                                  <span className="absolute top-0.5 right-0.5 rounded-full bg-orange-600 text-white text-[9px] font-bold px-1">
                                    ✓
                                  </span>
                                )}
                                {selected && (
                                  <div
                                    className="mt-0.5 flex items-center justify-center gap-0.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setAeVariantQty(draft.key, v.skuAttr, qty - 1)}
                                      className="w-4 h-4 leading-none rounded bg-slate-200 hover:bg-slate-300 font-bold"
                                    >
                                      −
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      max={999}
                                      value={qty}
                                      onChange={(e) => setAeVariantQty(draft.key, v.skuAttr, Number(e.target.value))}
                                      className="w-8 rounded border border-orange-300 px-0.5 text-center text-[10px] font-bold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setAeVariantQty(draft.key, v.skuAttr, qty + 1)}
                                      className="w-4 h-4 leading-none rounded bg-slate-200 hover:bg-slate-300 font-bold"
                                    >
                                      +
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedSummary.units > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-white p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-600">
                    Resumen ({selectedSummary.units} ud. / {selectedSummary.options} opc.):
                  </span>
                  <span className="font-bold text-slate-900">
                    Productos: {selectedSummary.productsSubtotal.toFixed(2)} €
                  </span>
                </div>

                <button
                  type="button"
                  onClick={calculateAeCost}
                  disabled={calculatingCost}
                  className="w-full bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg transition cursor-pointer"
                >
                  {calculatingCost ? "Calculando envío en AliExpress…" : "💰 Calcular coste total con envío"}
                </button>

                {costEstimate && (
                  <div className="pt-1 border-t border-slate-100 space-y-1 text-[10px]">
                    {costEstimate.lines.map((ln, idx) => (
                      <div key={idx} className="flex items-center justify-between text-slate-600 gap-2">
                        <span className="truncate">
                          {ln.quantity}× {ln.variantLabel || ln.productId} ({ln.serviceName})
                        </span>
                        <span className="shrink-0 font-mono">
                          {ln.subtotal.toFixed(2)}€ + {ln.shippingCost.toFixed(2)}€
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                      <span>Subtotal productos:</span>
                      <span>{costEstimate.productsTotal.toFixed(2)} €</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Envío AliExpress:</span>
                      <span>{costEstimate.shippingTotal.toFixed(2)} €</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-black text-emerald-800 pt-0.5">
                      <span>Total pedido AliExpress:</span>
                      <span>{costEstimate.grandTotal.toFixed(2)} €</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={placeOrderInAliExpress}
              disabled={placingAeOrder}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-bold px-2.5 py-2 rounded-lg transition cursor-pointer shadow-sm"
            >
              {placingAeOrder ? "Creando pedido en AliExpress…" : "🚀 Realizar pedido en AliExpress (API)"}
            </button>
          </div>
        </details>
      )}

      {/* Estado en Tienda y Envío */}
      <div className="pt-2 mt-2 border-t border-slate-200 space-y-1.5">
        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          📦 Estado en Tienda y Envío
        </label>
        <select
          value={stateId}
          onChange={(e) => {
            setStateId(e.target.value);
          }}
          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold"
        >
          <option value="">Sin estado</option>
          {states.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          placeholder="Nº seguimiento (cliente)"
          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-mono"
        />
        {trimmedTracking && (
          <div className="flex items-center gap-2 text-[10px] px-0.5">
            <a
              href={liveTrackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-orange-600 hover:underline"
            >
              Cainiao Global ↗
            </a>
            <span className="text-slate-300">·</span>
            <a
              href={track17Url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-indigo-600 hover:underline"
            >
              17TRACK ↗
            </a>
          </div>
        )}
      </div>

      {showNotify && (
        <label className="flex items-center gap-1.5 text-[11px] text-slate-700 font-medium cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={notify}
            onChange={(e) => setNotify(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Enviar email de notificación al cliente al actualizar
        </label>
      )}

      {notify && selectedState && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 text-[11px] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Vista previa del email ({selectedState.name})
            </span>
            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
              Se enviará al guardar
            </span>
          </div>
          {templateNeedsTracking && (
            <p className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              ⚠️ Falta el nº de seguimiento: la plantilla omitirá el enlace de rastreo.
            </p>
          )}
          <div className="rounded bg-white border border-slate-200 p-2 space-y-1">
            <p className="font-bold text-slate-800 truncate">
              <span className="text-slate-400 font-normal">Asunto: </span>
              {previewSubject}
            </p>
            <p className="text-slate-600 whitespace-pre-wrap max-h-32 overflow-y-auto leading-relaxed text-[10.5px]">
              {previewBody}
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={saveOrder}
          disabled={loading}
          className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition"
        >
          {loading ? "..." : "Actualizar"}
        </button>
        {invoiceId ? (
          <a
            href={adminUrl(`/invoices/${invoiceId}`)}
            className="text-[10px] font-bold text-brand-600 hover:underline"
          >
            Factura #{invoiceNumber} →
          </a>
        ) : (
          <button
            type="button"
            onClick={generateInvoice}
            disabled={invoiceLoading}
            className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
          >
            {invoiceLoading ? "..." : "Generar factura"}
          </button>
        )}
      </div>
      {message && <span className="block text-[10px] font-bold text-emerald-600">{message}</span>}
      {error && <span className="block text-[10px] font-bold text-red-600">{error}</span>}
    </div>
  );
}
