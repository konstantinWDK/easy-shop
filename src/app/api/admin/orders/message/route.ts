import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { sendMail } from "@/lib/mailer";
import { crmReplyEmail } from "@/lib/email-templates";
import { touchThread } from "@/lib/support";
import { renderTemplatedEmail } from "@/lib/order-templates";

const MessageSchema = z.object({
  csrfToken: z.string().min(10),
  orderId: z.number().int().positive(),
  body: z.string().min(1).max(10000),
  /** asunto del email (plantilla o personalizado); sin él se usa el aviso de respuesta estándar */
  subject: z.string().max(200).optional(),
  /** Nota interna: se guarda en el pedido pero no se envía al cliente. */
  isPrivate: z.boolean().optional(),
});

/** Escribe al cliente desde el pedido (o añade una nota interna). Usa la conversación del pedido o crea una. */
export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-order-msg:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const parsed = MessageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    include: {
      customer: { select: { id: true, firstName: true, lastName: true, email: true } },
      threads: { orderBy: { updatedAt: "desc" }, take: 1 },
    },
  });
  if (!order) return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
  if (!order.customer?.email && !order.threads[0]) {
    return NextResponse.json({ error: "El pedido no tiene email de cliente." }, { status: 400 });
  }

  const employeeId = Number.isFinite(Number(session.sub)) ? Number(session.sub) : null;
  const thread =
    order.threads[0] ??
    (await prisma.customerThread.create({
      data: {
        orderId: order.id,
        customerId: order.customer?.id ?? null,
        email: order.customer!.email,
        status: "pending1",
        subject: parsed.data.subject?.trim() || `Pedido ${order.reference}`,
      },
    }));

  const message = await prisma.customerMessage.create({
    data: {
      threadId: thread.id,
      employeeId,
      authorType: "STAFF",
      body: parsed.data.body,
      isPrivate: Boolean(parsed.data.isPrivate),
      isRead: true,
    },
  });
  await prisma.customerThread.update({
    where: { id: thread.id },
    data: { updatedAt: new Date(), ...(parsed.data.isPrivate ? {} : { status: "pending1" }) },
  });
  await touchThread(prisma, thread.id);

  let emailSent = false;
  let emailSkipped = false;
  if (!parsed.data.isPrivate) {
    const name = order.customer ? `${order.customer.firstName} ${order.customer.lastName}`.trim() : "cliente";
    const mail = parsed.data.subject?.trim()
      ? renderTemplatedEmail({ subject: parsed.data.subject.trim(), body: parsed.data.body })
      : crmReplyEmail({ customerName: name, message: parsed.data.body, orderReference: order.reference });
    const res = await sendMail({
      to: thread.email,
      ...mail,
      log: { kind: "order_message", orderId: order.id, customerId: order.customer?.id ?? null, threadId: thread.id },
    });
    emailSent = res.ok;
    emailSkipped = Boolean(res.skipped);
    if (res.messageId) {
      await prisma.customerMessage.update({ where: { id: message.id }, data: { emailMessageId: res.messageId } });
    }
  }

  return NextResponse.json({ ok: true, messageId: message.id, threadId: thread.id, emailSent, emailSkipped });
}
