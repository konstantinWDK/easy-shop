import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { adminUrl } from "@/lib/urls";
import { AdminCrmReply } from "@/components/AdminCrmReply";
import { SupportSpamButton } from "@/components/SupportSpamActions";
import { SupportStatusSelect } from "@/components/SupportStatusSelect";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  open: "Abierta",
  closed: "Cerrada",
  pending1: "A la espera de cliente",
  pending2: "Atendido / En gestión",
  spam: "Spam",
};

export default async function AdminCrmThreadPage({ params }: { params: { id: string } }) {
  const threadId = Number(params.id);
  if (!threadId || isNaN(threadId)) notFound();

  const thread = await prisma.customerThread.findUnique({
    where: { id: threadId },
    include: {
      customer: true,
      order: { select: { id: true, reference: true, totalPaidTaxIncl: true, createdAt: true } },
      product: { select: { id: true, name: true, slug: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { employee: { select: { firstName: true, lastName: true } } },
      },
    },
  });

  if (!thread) notFound();

  // Al abrir la conversación, los mensajes del cliente quedan leídos.
  if (thread.messages.some((m) => m.authorType === "CUSTOMER" && !m.isRead)) {
    await prisma.customerMessage.updateMany({
      where: { threadId: thread.id, authorType: "CUSTOMER", isRead: false },
      data: { isRead: true },
    });
  }

  const emailOrConditions: Array<Record<string, unknown>> = [{ threadId: thread.id }];
  if (thread.orderId) emailOrConditions.push({ orderId: thread.orderId });
  if (thread.customerId) emailOrConditions.push({ customerId: thread.customerId });
  if (thread.email) emailOrConditions.push({ to: thread.email });

  const [customerOrders, relatedEmails] = await Promise.all([
    !thread.order && thread.customerId
      ? prisma.order.findMany({
          where: { customerId: thread.customerId },
          orderBy: { createdAt: "desc" },
          take: 3,
          select: { id: true, reference: true, totalPaidTaxIncl: true, createdAt: true },
        })
      : Promise.resolve([]),
    prisma.emailLog.findMany({
      where: { OR: emailOrConditions },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true,
        to: true,
        subject: true,
        kind: true,
        status: true,
        error: true,
        messageId: true,
        bodyText: true,
        orderId: true,
        createdAt: true,
      },
    }),
  ]);

  const msgMessageIds = new Set(thread.messages.map((m) => m.emailMessageId).filter(Boolean));
  const extraEmails = relatedEmails.filter((em) => !(em.messageId && msgMessageIds.has(em.messageId)));

  const KIND_LABEL: Record<string, string> = {
    order_confirmation: "Confirmación de pedido",
    order_state: "Cambio de estado",
    order_message: "Mensaje desde pedido",
    crm_reply: "Respuesta CRM",
    refund: "Reembolso",
    welcome: "Bienvenida",
    test: "Prueba",
    other: "Otro",
  };

  type TimelineItem =
    | { type: "msg"; createdAt: Date; m: (typeof thread.messages)[number] }
    | { type: "email"; createdAt: Date; em: (typeof extraEmails)[number] };

  const timeline: TimelineItem[] = [
    ...thread.messages.map((m) => ({ type: "msg" as const, createdAt: new Date(m.createdAt), m })),
    ...extraEmails.map((em) => ({ type: "email" as const, createdAt: new Date(em.createdAt), em })),
  ].sort((a, b) => +a.createdAt - +b.createdAt);

  const csrfToken = getOrCreateCsrfToken();
  const customerName = thread.customer
    ? `${thread.customer.firstName} ${thread.customer.lastName}`.trim()
    : "Cliente invitado";

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href={adminUrl("/crm")}
          className="text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          ← Volver al CRM
        </Link>
        <span className="text-[11px] font-mono text-slate-400">
          {thread.channel === "email" ? "✉️ Email" : "🌐 Web"} · Conversación #{thread.id}
          {thread.legacyId ? ` (PS:${thread.legacyId})` : ""}
        </span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 to-purple-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black">
              {thread.customer ? (
                <Link href={adminUrl(`/customers/${thread.customer.id}`)} className="hover:underline">
                  {customerName} →
                </Link>
              ) : (
                customerName
              )}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              <a href={`mailto:${thread.email}`} className="hover:underline">{thread.email}</a>
            </p>
            {thread.subject && <p className="text-sm font-semibold text-purple-100 mt-1">{thread.subject}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {thread.order && (
              <Link
                href={adminUrl(`/orders/${thread.order.id}`)}
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-1.5 rounded-full font-mono font-black transition shadow-sm"
              >
                Ir al Pedido {thread.order.reference} →
              </Link>
            )}
          </div>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3">
          <SupportStatusSelect
            threadId={thread.id}
            currentStatus={thread.status}
            csrfToken={csrfToken}
            variant="header"
          />
          <SupportSpamButton csrfToken={csrfToken} threadId={thread.id} isSpam={thread.status === "spam"} />
        </div>

        {!thread.order && customerOrders.length > 0 && (
          <div className="px-6 py-3 border-b border-slate-100 bg-amber-50/70 text-xs flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700">Pedidos del cliente:</span>
            {customerOrders.map((co) => (
              <Link
                key={co.id}
                href={adminUrl(`/orders/${co.id}`)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-purple-700 text-white font-mono font-bold text-[11px] px-2.5 py-1 transition"
              >
                {co.reference} ({Number(co.totalPaidTaxIncl || 0).toFixed(2)} €) →
              </Link>
            ))}
          </div>
        )}

        {thread.product && (
          <div className="px-6 py-3 border-b border-slate-100 bg-slate-50 text-xs">
            Producto consultado:{" "}
            <Link
              href={`/producto/${thread.product.slug}`}
              className="font-bold text-brand-600 hover:underline"
            >
              {thread.product.name}
            </Link>
          </div>
        )}

        <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto bg-slate-50/60">
          {timeline.map((item) => {
            if (item.type === "email") {
              const { em } = item;
              return (
                <div key={`email-${em.id}`} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-3 text-xs shadow-sm bg-indigo-50 border border-indigo-200 text-slate-800 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                      <span>
                        ✉️ Email enviado · Plantilla: {KIND_LABEL[em.kind] || em.kind} ({em.kind})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          em.status === "SENT"
                            ? "bg-emerald-100 text-emerald-800"
                            : em.status === "FAILED"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {em.status}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900">Asunto: {em.subject}</p>
                    {em.bodyText ? (
                      <pre className="whitespace-pre-wrap font-sans text-xs bg-white/80 border border-indigo-100 rounded-xl p-2.5 text-slate-700 leading-relaxed">
                        {em.bodyText}
                      </pre>
                    ) : (
                      <p className="italic text-slate-400">(Sin cuerpo de texto guardado)</p>
                    )}
                    {em.error && <p className="text-red-600 font-semibold">Error: {em.error}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 pt-0.5">
                      <span>{new Date(em.createdAt).toLocaleString("es-ES")} · Para: {em.to}</span>
                      <span className="font-mono break-all">
                        {em.messageId ? `UUID: ${em.messageId}` : `EmailLog #${em.id}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }

            const { m } = item;
            const isStaff = m.authorType === "STAFF";
            return (
              <div
                key={`msg-${m.id}`}
                className={`flex ${isStaff ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm shadow-sm whitespace-pre-wrap ${
                    m.isPrivate
                      ? "bg-amber-50 border border-amber-200 text-amber-900"
                      : isStaff
                      ? "bg-purple-700 text-white rounded-br-md"
                      : "bg-white border border-slate-200 text-slate-800 rounded-bl-md"
                  }`}
                >
                  <div
                    className={`text-[10px] font-extrabold uppercase tracking-wider mb-1 ${
                      isStaff ? "text-purple-200" : "text-slate-400"
                    }`}
                  >
                    {m.isPrivate ? "🔒 Nota interna · " : ""}
                    {isStaff
                      ? `Tienda · ${m.employee ? `${m.employee.firstName} ${m.employee.lastName}` : "Staff"}`
                      : customerName}
                  </div>
                  {m.body}
                  {m.fileName && (
                    <div className={`text-[11px] mt-1.5 ${isStaff ? "text-purple-200" : "text-slate-500"}`}>
                      📎 {m.fileName}
                      {thread.channel === "email" ? " (adjunto en el correo de info@)" : ""}
                    </div>
                  )}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 text-[10px] mt-1.5 ${
                      isStaff ? "text-purple-200/80" : "text-slate-400"
                    }`}
                  >
                    <span>{new Date(m.createdAt).toLocaleString("es-ES")}</span>
                    {m.emailMessageId && (
                      <span className="font-mono break-all">UUID: {m.emailMessageId}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {timeline.length === 0 && (
            <p className="text-center text-xs text-slate-400 py-8">
              Esta conversación todavía no tiene mensajes.
            </p>
          )}
        </div>

        <div className="p-6 border-t border-slate-200 bg-white">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">
            {thread.channel === "email" ? `Responder por email a ${thread.email}` : "Responder al cliente"}
          </h3>
          <AdminCrmReply
            threadId={thread.id}
            csrfToken={csrfToken}
            currentStatus={thread.status}
          />
          <p className="text-[11px] text-slate-400 mt-2">
            {thread.channel === "email"
              ? "Se envía desde info@example.com como respuesta al mismo hilo de correo. Si el cliente contesta, aparecerá aquí."
              : "La respuesta queda registrada, se envía al cliente por email y la ve en Mi cuenta."}
          </p>
        </div>
      </div>
    </div>
  );
}
