import React from "react";
import Link from "next/link";
import { adminUrl } from "@/lib/urls";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { getAeSettingsForUI } from "@/lib/aliexpress";
import { prisma } from "@/lib/prisma";
import { AliExpressOrdersClient } from "@/components/AliExpressOrdersClient";

export const dynamic = "force-dynamic";

export default async function AliExpressPage() {
  const csrfToken = getOrCreateCsrfToken();
  const settings = await getAeSettingsForUI();

  const storeOrders = await prisma.order.findMany({
    where: { valid: true },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      reference: true,
      createdAt: true,
      totalPaidTaxIncl: true,
      supplierOrderId: true,
      supplierTrackingNumber: true,
      customer: { select: { firstName: true, lastName: true } },
      deliveryAddress: { select: { firstName: true, lastName: true } },
      items: { take: 1, select: { productName: true } },
    },
  });

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">AliExpress — Pedidos conectados y seguimiento</h2>
          <p className="text-xs text-slate-500">
            Conecta cualquier pedido que hagas en AliExpress con el pedido de tu tienda para mantener el código de seguimiento al día (nunca envía emails automáticos al cliente).
          </p>
        </div>
        <Link
          href={adminUrl("/aliexpress/settings")}
          className="text-xs font-bold text-orange-600 hover:underline"
        >
          ⚙️ Configuración API
        </Link>
      </div>

      {!settings.hasToken ? (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-bold text-orange-900">
            Conecta tu cuenta de AliExpress para ver tus pedidos aquí
          </p>
          <p className="text-xs text-orange-700">
            {settings.configured
              ? "Las credenciales están guardadas. Solo falta autorizar tu cuenta."
              : "Primero configura el App Key y App Secret en ajustes."}
          </p>
          <Link
            href={adminUrl("/aliexpress/settings")}
            className="inline-block bg-orange-600 text-white font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-orange-700"
          >
            {settings.configured ? "Autorizar cuenta" : "Ir a configuración"}
          </Link>
        </div>
      ) : (
        <AliExpressOrdersClient
          csrfToken={csrfToken}
          storeOrders={storeOrders.map((o) => {
            const customerName =
              [o.deliveryAddress?.firstName, o.deliveryAddress?.lastName].filter(Boolean).join(" ").trim() ||
              [o.customer?.firstName, o.customer?.lastName].filter(Boolean).join(" ").trim() ||
              "Cliente";
            return {
              id: o.id,
              reference: o.reference,
              customerName,
              productName: o.items[0]?.productName || "",
              date: new Date(o.createdAt).toLocaleDateString("es-ES"),
              total: `${Number(o.totalPaidTaxIncl || 0).toFixed(2)} €`,
              supplierOrderId: o.supplierOrderId || null,
              supplierTrackingNumber: o.supplierTrackingNumber || null,
            };
          })}
        />
      )}
    </div>
  );
}
