import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clientIp } from "@/lib/payments/checkout";
import { fillTemplate, orderVars, renderTemplatedEmail } from "@/lib/order-templates";
import { sendMail } from "@/lib/mailer";
import { loadSmtpConfig } from "@/lib/smtp-config";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_state"),
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(2).max(80),
    color,
    sendEmail: z.boolean(),
    emailSubject: z.string().max(200).nullable().optional(),
    emailBody: z.string().max(20000).nullable().optional(),
    paid: z.boolean(),
    shipped: z.boolean(),
    delivered: z.boolean(),
    hidden: z.boolean(),
  }),
  z.object({ action: z.literal("delete_state"), id: z.number().int().positive() }),
  z.object({
    action: z.literal("save_template"),
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(2).max(80),
    subject: z.string().max(200).nullable().optional(),
    body: z.string().min(1).max(20000),
    active: z.boolean(),
  }),
  z.object({ action: z.literal("delete_template"), id: z.number().int().positive() }),
  /** Texto de una plantilla (de estado o de mensaje) ya rellenado con los datos del pedido. */
  z.object({ action: z.literal("render"), source: z.string().regex(/^(state|tpl):\d+$/), orderId: z.number().int().positive().optional(), shippingNumber: z.string().trim().max(120).optional() }),
  /** Vista previa o envío de prueba a la cuenta de la tienda. */
  z.object({ action: z.literal("preview"), subject: z.string().max(200), body: z.string().max(20000), orderId: z.number().int().positive().optional(), send: z.boolean().optional() }),
]);

async function orderForTemplate(orderId?: number) {
  if (!orderId) {
    // Pedido de ejemplo: el más reciente.
    return prisma.order.findFirst({ orderBy: { id: "desc" }, include: { customer: true, state: true } });
  }
  return prisma.order.findUnique({ where: { id: orderId }, include: { customer: true, state: true } });
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-templates:${clientIp(req.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const raw = await req.json().catch(() => null);
  if (!raw || !validateAdminCsrf(raw.csrfToken)) return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  const d = parsed.data;

  switch (d.action) {
    case "save_state": {
      const data = {
        name: d.name,
        color: d.color,
        sendEmail: d.sendEmail && Boolean(d.emailBody?.trim()),
        emailSubject: d.emailSubject?.trim() || null,
        emailBody: d.emailBody?.trim() || null,
        paid: d.paid,
        shipped: d.shipped,
        delivered: d.delivered,
        hidden: d.hidden,
      };
      const st = d.id
        ? await prisma.orderState.update({ where: { id: d.id }, data })
        : await prisma.orderState.create({ data: { ...data, position: 100 } });
      return NextResponse.json({ ok: true, id: st.id });
    }
    case "delete_state": {
      const used = await prisma.order.count({ where: { stateId: d.id } });
      if (used) return NextResponse.json({ error: `No se puede borrar: lo usan ${used} pedidos. Puedes ocultarlo.` }, { status: 409 });
      await prisma.orderState.delete({ where: { id: d.id } });
      return NextResponse.json({ ok: true });
    }
    case "save_template": {
      const data = { name: d.name, subject: d.subject?.trim() || null, body: d.body.trim(), active: d.active };
      const t = d.id ? await prisma.messageTemplate.update({ where: { id: d.id }, data }) : await prisma.messageTemplate.create({ data });
      return NextResponse.json({ ok: true, id: t.id });
    }
    case "delete_template": {
      await prisma.messageTemplate.delete({ where: { id: d.id } });
      return NextResponse.json({ ok: true });
    }
    case "render": {
      const [kind, idStr] = d.source.split(":");
      const id = Number(idStr);
      const src =
        kind === "state"
          ? await prisma.orderState.findUnique({ where: { id }, select: { name: true, emailSubject: true, emailBody: true } }).then((s) =>
              s ? { subject: s.emailSubject || `{shop_name}: ${s.name} – pedido {order_name}`, body: s.emailBody || "", stateName: s.name } : null
            )
          : await prisma.messageTemplate.findUnique({ where: { id }, select: { subject: true, body: true } }).then((t) =>
              t ? { subject: t.subject || "", body: t.body, stateName: undefined as string | undefined } : null
            );
      if (!src) return NextResponse.json({ error: "Plantilla no encontrada." }, { status: 404 });
      const order = d.orderId ? await orderForTemplate(d.orderId) : null;
      const effectiveOrder =
        order && d.shippingNumber
          ? { ...order, shippingNumber: d.shippingNumber, supplierTrackingUrl: null }
          : order;
      const vars = orderVars(effectiveOrder, src.stateName ? { state_name: src.stateName } : {});
      if (!effectiveOrder && d.shippingNumber) {
        vars.shipping_number = d.shippingNumber;
        vars.tracking_url = `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(d.shippingNumber)}&otherMailNoList=`;
      }
      return NextResponse.json({ ok: true, subject: fillTemplate(src.subject, vars), body: fillTemplate(src.body, vars) });
    }
    case "preview": {
      const order = await orderForTemplate(d.orderId);
      const vars = orderVars(order);
      const mail = renderTemplatedEmail({ subject: fillTemplate(d.subject || "(sin asunto)", vars), body: fillTemplate(d.body, vars) });
      if (d.send) {
        const cfg = await loadSmtpConfig();
        if (!cfg?.user) return NextResponse.json({ error: "No hay buzón configurado." }, { status: 400 });
        const r = await sendMail({ to: cfg.user, subject: `[PRUEBA] ${mail.subject}`, html: mail.html, text: mail.text, log: { kind: "test" } });
        return NextResponse.json({ ok: r.ok, sentTo: cfg.user, error: r.error });
      }
      return NextResponse.json({ ok: true, subject: mail.subject, html: mail.html, sampleOrder: order?.reference ?? null });
    }
  }
}
