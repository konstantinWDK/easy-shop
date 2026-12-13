import React from "react";
import { prisma } from "@/lib/prisma";
import { getPayPalConfig, getLegacyPayPalConfig } from "@/lib/payments/paypal";
import { AdminPayPalDashboard } from "@/components/AdminPayPalDashboard";
import { maskEmail } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function AdminPayPalPage() {
  const primaryCfg = getPayPalConfig();
  const legacyCfg = getLegacyPayPalConfig();

  // Estadísticas y pedidos de PayPal en la tienda
  let totalRevenue = 0;
  let orderCount = 0;
  let refundCount = 0;
  let refundTotal = 0;
  let recentOrders: Array<{
    id: number;
    reference: string;
    customerName: string;
    customerEmail: string;
    amount: number;
    paypalOrderId: string | null;
    stateName: string;
    stateColor: string;
    createdAt: string;
    testMode: boolean;
  }> = [];

  try {
    const ppCondition = {
      OR: [
        { paymentMethod: { contains: "paypal", mode: "insensitive" as const } },
        { paypalOrderId: { not: null } },
      ],
    };

    const [count, sumAgg, refunds, orders] = await Promise.all([
      prisma.order.count({ where: ppCondition }),
      prisma.order.aggregate({
        _sum: { totalPaidTaxIncl: true },
        where: { ...ppCondition, valid: true },
      }),
      prisma.orderRefund.findMany({
        where: { provider: "paypal", status: "COMPLETED" },
        select: { amount: true },
      }),
      prisma.order.findMany({
        where: ppCondition,
        orderBy: { createdAt: "desc" },
        take: 15,
        include: {
          customer: { select: { firstName: true, lastName: true, email: true } },
          state: { select: { name: true, color: true } },
        },
      }),
    ]);

    orderCount = count;
    totalRevenue = Number(sumAgg._sum.totalPaidTaxIncl || 0);
    refundCount = refunds.length;
    refundTotal = refunds.reduce((acc, r) => acc + Number(r.amount), 0);

    recentOrders = orders.map((o) => ({
      id: o.id,
      reference: o.reference,
      customerName: o.customer ? `${o.customer.firstName} ${o.customer.lastName}`.trim() : "Cliente invitado",
      customerEmail: o.customer?.email ? maskEmail(o.customer.email) : "-",
      amount: Number(o.totalPaidTaxIncl || 0),
      paypalOrderId: o.paypalOrderId,
      stateName: o.state?.name || "Completado",
      stateColor: o.state?.color || "#10b981",
      createdAt: new Date(o.createdAt).toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      testMode: o.testMode,
    }));
  } catch {
    // Si la DB estuviera inaccesible en build
  }

  const primaryAccount = {
    name: "Max Shop",
    role: "primary" as const,
    clientId: primaryCfg?.clientId || "No configurado",
    mode: primaryCfg?.mode || "live",
    webhookId: primaryCfg?.webhookId || undefined,
    webhookUrl: "https://example.com/api/paypal/webhook",
    statusText: "Activa para cobros en vivo",
  };

  const legacyAccount = legacyCfg
    ? {
        name: "Cuenta Anterior (APP-8RD90647SB579721F)",
        role: "legacy" as const,
        clientId: legacyCfg.clientId,
        mode: legacyCfg.mode,
        webhookId: legacyCfg.webhookId || undefined,
        statusText: "Preservada para soporte de pedidos y reembolsos históricos",
      }
    : null;

  return (
    <AdminPayPalDashboard
      primaryAccount={primaryAccount}
      legacyAccount={legacyAccount}
      stats={{
        totalRevenue,
        orderCount,
        refundCount,
        refundTotal,
      }}
      recentOrders={recentOrders}
    />
  );
}
