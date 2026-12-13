import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clientIp } from "@/lib/payments/checkout";
import { sendMail } from "@/lib/mailer";
import { fillTemplate, orderVars, renderTemplatedEmail } from "@/lib/order-templates";
import { touchThread } from "@/lib/support";

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    customerId: z.number().int().positive(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().max(100),
    email: z.string().trim().email().max(255),
    company: z.string().trim().max(128).nullable(),
    note: z.string().max(5000).nullable(),
    newsletter: z.boolean(),
    active: z.boolean(),
  }),
  /** Escribir al cliente fuera de un pedido (abre una conversación nueva). */
  z.object({
    action: z.literal("message"),
    customerId: z.number().int().positive(),
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(10000),
  }),
  z.object({ action: z.literal("render"), customerId: z.number().int().positive(), templateId: z.number().int().positive() }),
]);

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-customers:${clientIp(req.headers)}`, 40, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const raw = await req.json().catch(() => null);
  if (!raw || !validateAdminCsrf(raw.csrfToken)) return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Revisa los datos." }, { status: 400 });
  const d = parsed.data;
  const customer = await prisma.customer.findUnique({ where: { id: d.customerId } });
  if (!customer) return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });

  if (d.action === "update") {
    const email = d.email.toLowerCase();
    if (email !== customer.email) {
      const taken = await prisma.customer.findUnique({ where: { email }, select: { id: true } });
      if (taken) return NextResponse.json({ error: "Ese email ya lo usa otro cliente." }, { status: 409 });
    }
    await prisma.customer.update({
      where: { id: customer.id },
      data: { firstName: d.firstName, lastName: d.lastName, email, company: d.company || null, note: d.note || null, newsletter: d.newsletter, active: d.active },
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "render") {
    const t = await prisma.messageTemplate.findUnique({ where: { id: d.templateId } });
    if (!t) return NextResponse.json({ error: "Plantilla no encontrada." }, { status: 404 });
    const lastOrder = await prisma.order.findFirst({ where: { customerId: customer.id }, orderBy: { createdAt: "desc" }, include: { customer: true, state: true } });
    const vars = orderVars(lastOrder, { firstname: customer.firstName, lastname: customer.lastName });
    return NextResponse.json({ ok: true, subject: fillTemplate(t.subject || "", vars), body: fillTemplate(t.body, vars) });
  }

  // message
  const employeeId = Number.isFinite(Number(session.sub)) ? Number(session.sub) : null;
  const thread = await prisma.customerThread.create({
    data: { customerId: customer.id, email: customer.email, channel: "email", subject: d.subject, status: "pending1" },
  });
  const message = await prisma.customerMessage.create({
    data: { threadId: thread.id, employeeId, authorType: "STAFF", body: d.body, isRead: true },
  });
  await touchThread(prisma, thread.id);
  const mail = renderTemplatedEmail({ subject: d.subject, body: d.body });
  const r = await sendMail({ to: customer.email, ...mail, log: { kind: "crm_reply", customerId: customer.id, threadId: thread.id } });
  if (r.messageId) await prisma.customerMessage.update({ where: { id: message.id }, data: { emailMessageId: r.messageId } });
  return NextResponse.json({ ok: true, threadId: thread.id, emailSent: r.ok });
}
