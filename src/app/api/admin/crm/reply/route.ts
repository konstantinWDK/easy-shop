import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { sendMail } from "@/lib/mailer";
import { crmReplyEmail } from "@/lib/email-templates";
import { touchThread } from "@/lib/support";

const ReplySchema = z.object({
  csrfToken: z.string().min(10),
  threadId: z.number().int().positive(),
  body: z.string().min(1).max(10000),
  status: z.enum(["open", "closed", "pending1", "pending2"]).optional(),
  /** Nota interna: se guarda en la conversación pero no se envía al cliente. */
  isPrivate: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-crm:${clientIp}`, 40, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = ReplySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const thread = await prisma.customerThread.findUnique({
      where: { id: parsed.data.threadId },
      include: {
        customer: { select: { firstName: true, lastName: true } },
        order: { select: { reference: true } },
        messages: {
          where: { emailMessageId: { not: null } },
          orderBy: { createdAt: "asc" },
          select: { emailMessageId: true, authorType: true },
        },
      },
    });
    if (!thread) {
      return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
    }

    const employeeId = Number(session.sub);
    const message = await prisma.customerMessage.create({
      data: {
        threadId: thread.id,
        employeeId: Number.isFinite(employeeId) ? employeeId : null,
        authorType: "STAFF",
        body: parsed.data.body,
        isPrivate: Boolean(parsed.data.isPrivate),
        isRead: true,
      },
    });
    // Al responder, los mensajes del cliente quedan leídos.
    await prisma.customerMessage.updateMany({
      where: { threadId: thread.id, authorType: "CUSTOMER", isRead: false },
      data: { isRead: true },
    });

    await prisma.customerThread.update({
      where: { id: thread.id },
      data: {
        updatedAt: new Date(),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
      },
    });

    await touchThread(prisma, thread.id);

    if (parsed.data.isPrivate) {
      return NextResponse.json({ ok: true, messageId: message.id, emailSent: false, emailSkipped: true });
    }

    const customerName = thread.customer
      ? `${thread.customer.firstName} ${thread.customer.lastName}`.trim()
      : "cliente";
    const emailContent = crmReplyEmail({
      customerName,
      message: parsed.data.body,
      orderReference: thread.order?.reference ?? null,
    });
    // Correos entrantes: se responde en el mismo hilo ("Re: asunto") para que el cliente lo vea seguido.
    const ids = thread.messages.map((m) => m.emailMessageId!).filter(Boolean);
    const lastCustomerId = [...thread.messages].reverse().find((m) => m.authorType === "CUSTOMER")?.emailMessageId;
    const subject =
      thread.channel === "email" && thread.subject
        ? /^re:/i.test(thread.subject)
          ? thread.subject
          : `Re: ${thread.subject}`
        : emailContent.subject;
    const mailResult = await sendMail({
      to: thread.email,
      subject,
      html: emailContent.html,
      text: emailContent.text,
      inReplyTo: lastCustomerId || ids[ids.length - 1] || undefined,
      references: ids.slice(-10),
      log: { kind: "crm_reply", threadId: thread.id, customerId: thread.customerId, orderId: thread.orderId },
    });
    if (mailResult.messageId) {
      await prisma.customerMessage.update({
        where: { id: message.id },
        data: { emailMessageId: mailResult.messageId },
      });
    }

    return NextResponse.json({
      ok: true,
      messageId: message.id,
      emailSent: mailResult.ok,
      emailSkipped: Boolean(mailResult.skipped),
    });
  } catch {
    return NextResponse.json({ error: "Error guardando la respuesta." }, { status: 500 });
  }
}
