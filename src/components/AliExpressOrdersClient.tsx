"use client";

import React, { useCallback, useEffect, useState } from "react";

const ADMIN = process.env.NEXT_PUBLIC_ADMIN_PATH || "/panel-jmax-8f4k9x";

interface AeOrder {
  orderId: string;
  orderStatus: string;
  productName: string;
  productImage?: string;
  quantity: number;
  totalPrice: string;
  currency: string;
  createdAt: string;
  trackingId?: string;
  carrierName?: string;
  linkedOrder: { id: number; reference: string } | null;
}

interface StoreOrder {
  id: number;
  reference: string;
  customerName?: string;
  productName?: string;
  date: string;
  total: string;
  supplierOrderId?: string | null;
  supplierTrackingNumber?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  PLACE_ORDER_SUCCESS: "Realizado",
  IN_CANCEL: "Cancelando",
  WAIT_SELLER_SEND_GOODS: "Esperando envío",
  SELLER_PART_SEND_GOODS: "Parcialmente enviado",
  WAIT_BUYER_ACCEPT_GOODS: "Enviado",
  FUND_PROCESSING: "Procesando pago",
  FINISH: "Completado",
  IN_ISSUE: "En disputa",
  IN_FROZEN: "Congelado",
  WAIT_SELLER_EXAMINE_MONEY: "Verificando pago",
  RISK_CONTROL: "Control de riesgo",
};

const STATUS_TONE: Record<string, string> = {
  FINISH: "bg-emerald-100 text-emerald-800",
  WAIT_BUYER_ACCEPT_GOODS: "bg-blue-100 text-blue-800",
  WAIT_SELLER_SEND_GOODS: "bg-amber-100 text-amber-800",
  SELLER_PART_SEND_GOODS: "bg-amber-100 text-amber-800",
  IN_CANCEL: "bg-red-100 text-red-800",
  IN_ISSUE: "bg-red-100 text-red-800",
};

export function AliExpressOrdersClient({
  csrfToken,
  storeOrders,
}: {
  csrfToken: string;
  storeOrders: StoreOrder[];
}) {
  const [orders, setOrders] = useState<AeOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [selectedStore, setSelectedStore] = useState<Record<string, number>>({});
  const [linkMessage, setLinkMessage] = useState<Record<string, string>>({});

  // Formulario superior para conectar rápidamente cualquier pedido nuevo de AliExpress
  const firstUnlinked = storeOrders.find((s) => !s.supplierOrderId)?.id || storeOrders[0]?.id || 0;
  const [quickStoreOrderId, setQuickStoreOrderId] = useState<number>(firstUnlinked);
  const [quickAliOrderId, setQuickAliOrderId] = useState("");
  const [quickConnecting, setQuickConnecting] = useState(false);

  const fetchOrders = useCallback(async (p: number) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "list", page: p }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Error cargando pedidos.");
        return;
      }
      setOrders(data.orders || []);
      setTotal(data.total || 0);
      setPage(p);
    } catch {
      setError("Error de red.");
    } finally {
      setLoading(false);
    }
  }, [csrfToken]);

  useEffect(() => {
    fetchOrders(1);
  }, [fetchOrders]);

  async function connectNewOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!quickStoreOrderId || !quickAliOrderId.trim()) {
      setError("Selecciona el pedido de tu tienda y pega el ID del pedido de AliExpress.");
      return;
    }
    setQuickConnecting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "link",
          orderId: quickStoreOrderId,
          aliOrderId: quickAliOrderId.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo conectar el pedido.");
        return;
      }
      setNotice(data?.message || "✓ Pedido conectado correctamente.");
      setQuickAliOrderId("");
      await fetchOrders(1);
    } catch {
      setError("Error de red al conectar el pedido.");
    } finally {
      setQuickConnecting(false);
    }
  }

  async function syncAllTracking() {
    setSyncingAll(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "sync_all" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Error sincronizando todos los pedidos.");
        return;
      }
      setNotice(data?.message || "✓ Seguimientos actualizados.");
      await fetchOrders(page);
    } catch {
      setError("Error de red.");
    } finally {
      setSyncingAll(false);
    }
  }

  async function linkOrder(aliOrderId: string) {
    const storeOrderId = selectedStore[aliOrderId];
    if (!storeOrderId) return;
    const ae = orders.find((o) => o.orderId === aliOrderId);
    setLinkingId(aliOrderId);
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          action: "link",
          orderId: storeOrderId,
          aliOrderId,
          trackingId: ae?.trackingId || undefined,
          carrierName: ae?.carrierName || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkMessage((m) => ({ ...m, [aliOrderId]: data?.error || "Error" }));
        return;
      }
      setLinkMessage((m) => ({ ...m, [aliOrderId]: data?.message || "Vinculado ✓" }));
      const storeRef = storeOrders.find((s) => s.id === storeOrderId)?.reference || "";
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === aliOrderId ? { ...o, linkedOrder: { id: storeOrderId, reference: storeRef } } : o
        )
      );
    } catch {
      setLinkMessage((m) => ({ ...m, [aliOrderId]: "Error de red" }));
    } finally {
      setLinkingId(null);
    }
  }

  async function syncTracking(aliOrderId: string, storeOrderId: number) {
    setLinkingId(aliOrderId);
    try {
      const res = await fetch("/api/admin/aliexpress/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, action: "sync_tracking", orderId: storeOrderId, aliOrderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkMessage((m) => ({ ...m, [aliOrderId]: data?.error || "Error" }));
        return;
      }
      if (data?.hasTracking && data?.tracking?.trackingId) {
        setLinkMessage((m) => ({ ...m, [aliOrderId]: `Tracking: ${data.tracking.trackingId} ✓` }));
        setOrders((prev) =>
          prev.map((o) =>
            o.orderId === aliOrderId
              ? {
                  ...o,
                  trackingId: data.tracking.trackingId,
                  carrierName: data.tracking.carrierName,
                  orderStatus: data.orderStatus || o.orderStatus,
                }
              : o
          )
        );
      } else {
        setLinkMessage((m) => ({
          ...m,
          [aliOrderId]: `Sin tracking aún (${data?.statusLabel || "esperando envío"})`,
        }));
      }
    } catch {
      setLinkMessage((m) => ({ ...m, [aliOrderId]: "Error de red" }));
    } finally {
      setLinkingId(null);
    }
  }

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-4">
      {/* Panel para conectar manualmente un pedido de AliExpress con un pedido de la tienda */}
      <form
        onSubmit={connectNewOrder}
        className="bg-orange-50/70 border border-orange-200 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-orange-900">
              🔗 Conectar un pedido de AliExpress con un pedido de tu tienda
            </h3>
            <p className="text-xs text-orange-800/80">
              Cuando compres el producto en AliExpress, selecciona aquí el pedido de tu tienda y pega el ID del pedido de AliExpress (o su enlace). Así tendrás el estado y el código de seguimiento siempre sincronizados.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              1. Pedido de tu tienda (Easy Shop)
            </label>
            <select
              value={quickStoreOrderId}
              onChange={(e) => setQuickStoreOrderId(Number(e.target.value))}
              className="w-full rounded-xl border border-orange-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              {storeOrders.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.reference} · {s.customerName ? `${s.customerName} · ` : ""}
                  {s.date} · {s.total}
                  {s.productName ? ` — ${s.productName.slice(0, 38)}` : ""}
                  {s.supplierOrderId ? ` (Ya conectado: ${s.supplierOrderId})` : " (Sin conectar)"}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              2. ID del pedido en AliExpress (o URL del pedido)
            </label>
            <input
              value={quickAliOrderId}
              onChange={(e) => setQuickAliOrderId(e.target.value)}
              placeholder="Ej: 3077977009455126"
              className="w-full rounded-xl border border-orange-300 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={quickConnecting || !quickAliOrderId.trim() || !quickStoreOrderId}
              className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer shadow-sm"
            >
              {quickConnecting ? "Conectando…" : "🔗 Conectar"}
            </button>
          </div>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {total > 0 ? `${total} pedido(s) conectados a AliExpress` : "Sin pedidos conectados todavía"}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={syncAllTracking}
            disabled={syncingAll || loading || total === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-1.5 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {syncingAll ? "Sincronizando seguimientos…" : "🔄 Sincronizar seguimiento de todos (sin enviar emails)"}
          </button>
          <button
            onClick={() => fetchOrders(page)}
            disabled={loading}
            className="bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs px-4 py-1.5 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Cargando…" : "↻ Recargar tabla"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 font-bold">
          {notice}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 font-semibold">
          {error}
        </div>
      )}

      {orders.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">ID AliExpress</th>
                <th className="text-left px-4 py-3">Producto</th>
                <th className="text-left px-4 py-3">Estado en AliExpress</th>
                <th className="text-left px-4 py-3">Código de seguimiento</th>
                <th className="text-left px-4 py-3">Total</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Pedido Tienda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr key={o.orderId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                    <a
                      href={`https://www.aliexpress.com/p/order/detail.html?orderId=${encodeURIComponent(o.orderId)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-orange-700 hover:underline"
                    >
                      {o.orderId} ↗
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {o.productImage && (
                        <img src={o.productImage} alt="" className="w-8 h-8 rounded object-cover" />
                      )}
                      <span className="text-slate-700 line-clamp-2 max-w-[220px]">
                        {o.productName}
                        {o.quantity > 1 && <span className="text-slate-400"> ×{o.quantity}</span>}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] whitespace-nowrap ${
                        STATUS_TONE[o.orderStatus] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {STATUS_LABELS[o.orderStatus] || o.orderStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {o.trackingId ? (
                      <div className="space-y-0.5">
                        <span className="font-bold text-slate-900 block">{o.trackingId}</span>
                        {o.carrierName && <span className="block text-[10px] text-slate-400 font-sans">{o.carrierName}</span>}
                        <div className="flex items-center gap-2 text-[10px] font-sans">
                          <a
                            href={`https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(o.trackingId)}&otherMailNoList=`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-orange-600 hover:underline"
                          >
                            Cainiao ↗
                          </a>
                          <a
                            href={`https://t.17track.net/es#nums=${encodeURIComponent(o.trackingId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-indigo-600 hover:underline"
                          >
                            17TRACK ↗
                          </a>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 font-sans text-[11px]">Pendiente de envío</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-bold">
                    {o.totalPrice} {o.currency}
                  </td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{o.createdAt}</td>
                  <td className="px-4 py-3">
                    {o.linkedOrder ? (
                      <div className="space-y-1">
                        <a
                          href={`${ADMIN}/orders/${o.linkedOrder.id}`}
                          className="font-mono font-bold text-emerald-700 hover:underline block"
                        >
                          Abrir {o.linkedOrder.reference} →
                        </a>
                        <button
                          onClick={() => syncTracking(o.orderId, o.linkedOrder!.id)}
                          disabled={linkingId === o.orderId}
                          className="block text-[10px] font-bold text-orange-600 hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {linkingId === o.orderId ? "Consultando…" : "🔄 Comprobar tracking"}
                        </button>
                        {linkMessage[o.orderId] && (
                          <span className="block text-[10px] text-slate-600 font-semibold">{linkMessage[o.orderId]}</span>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <select
                          value={selectedStore[o.orderId] || ""}
                          onChange={(e) => setSelectedStore((s) => ({ ...s, [o.orderId]: Number(e.target.value) }))}
                          className="w-full rounded-lg border border-orange-200 px-2 py-1 text-[11px] bg-orange-50/50"
                        >
                          <option value="">Vincular a…</option>
                          {storeOrders.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.reference} · {s.date} · {s.total}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => linkOrder(o.orderId)}
                          disabled={!selectedStore[o.orderId] || linkingId === o.orderId}
                          className="text-[10px] font-bold text-orange-700 hover:underline disabled:opacity-50"
                        >
                          {linkingId === o.orderId ? "Vinculando…" : "Vincular →"}
                        </button>
                        {linkMessage[o.orderId] && (
                          <span className="block text-[10px] text-emerald-600 font-semibold">{linkMessage[o.orderId]}</span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => fetchOrders(page - 1)}
            disabled={page <= 1 || loading}
            className="px-3 py-1 rounded-lg border text-xs font-bold disabled:opacity-30"
          >
            ← Anterior
          </button>
          <span className="text-xs text-slate-500">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => fetchOrders(page + 1)}
            disabled={page >= totalPages || loading}
            className="px-3 py-1 rounded-lg border text-xs font-bold disabled:opacity-30"
          >
            Siguiente →
          </button>
        </div>
      )}
    </div>
  );
}
