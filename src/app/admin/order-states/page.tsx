import React from "react";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { TEMPLATE_VARIABLES } from "@/lib/order-templates";
import { AdminTemplatesClient } from "@/components/AdminTemplatesClient";

export const dynamic = "force-dynamic";

export default async function OrderStatesPage() {
  const [states, templates, counts] = await Promise.all([
    prisma.orderState.findMany({ orderBy: [{ hidden: "asc" }, { position: "asc" }] }),
    prisma.messageTemplate.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] }),
    prisma.order.groupBy({ by: ["stateId"], _count: { _all: true } }),
  ]);
  const used = Object.fromEntries(counts.map((c) => [c.stateId ?? 0, c._count._all]));
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Estados y plantillas</h2>
        <p className="text-xs text-slate-500">
          Cada estado puede enviar un email al cliente cuando el pedido pasa a él. Las plantillas de mensaje se usan para escribir a
          un cliente desde su pedido.
        </p>
      </div>
      <AdminTemplatesClient
        csrfToken={getOrCreateCsrfToken()}
        variables={TEMPLATE_VARIABLES}
        states={states.map((s) => ({
          id: s.id,
          legacyId: s.legacyId,
          name: s.name,
          color: s.color,
          sendEmail: s.sendEmail,
          emailSubject: s.emailSubject || "",
          emailBody: s.emailBody || "",
          paid: s.paid,
          shipped: s.shipped,
          delivered: s.delivered,
          hidden: s.hidden,
          orders: used[s.id] || 0,
        }))}
        templates={templates.map((t) => ({ id: t.id, name: t.name, subject: t.subject || "", body: t.body, active: t.active }))}
      />
    </div>
  );
}
