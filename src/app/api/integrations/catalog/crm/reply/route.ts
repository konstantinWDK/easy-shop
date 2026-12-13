import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiJson, audit, requireCatalogApi } from "@/lib/catalog-integration";
import { sendMail } from "@/lib/mailer";
import { crmReplyEmail } from "@/lib/email-templates";
import { touchThread } from "@/lib/support";

export const dynamic = "force-dynamic";

const Schema = z.object({
  threadId: z.number().int().positive(),
  body: z.string().min(1).max(10000),
  status: z.enum(["open", "closed", "pending1", "pending2"]).optional(),
  isPrivate: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  const denied = await requireCatalogApi(req, "crm-reply", 60, "write");
  if (denied) return denied;

  const json = await req.json().catch(() => null);
  const parsed = Schema.safeParse(json);
  if (!parsed.success) {
    return apiJson({ error: "Datos inválidos", issues: parsed.error.issues }, 400);
  }

  const { threadId, body, status, isPrivate } = parsed.data;

  const thread = await prisma.customerThread.findUnique({
    where: { id: threadId },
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
    return apiJson({ error: "Conversación no encontrada" }, 404);
  }

  const message = await prisma.customerMessage.create({
    data: {
      threadId: thread.id,
      employeeId: null,
      authorType: "STAFF",
      body,
      isPrivate,
      isRead: true,
    },
  });

  // Al responder, los mensajes del cliente quedan leídos
  await prisma.customerMessage.updateMany({
    where: { threadId: thread.id, authorType: "CUSTOMER", isRead: false },
    data: { isRead: true },
  });

  await prisma.customerThread.update({
    where: { id: thread.id },
    data: {
      updatedAt: new Date(),
      ...(status ? { status } : {}),
    },
  });

  await touchThread(prisma, thread.id);
  audit(req, "crm-reply", { threadId: thread.id, messageId: message.id, status, isPrivate });

  if (isPrivate) {
    return apiJson({ ok: true, messageId: message.id, emailSent: false, status });
  }

  const customerName = thread.customer
    ? `${thread.customer.firstName} ${thread.customer.lastName}`.trim()
    : "cliente";

  const emailContent = crmReplyEmail({
    customerName,
    message: body,
    orderReference: thread.order?.reference ?? null,
  });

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

  return apiJson({
    ok: true,
    messageId: message.id,
    emailSent: mailResult.ok,
    emailSkipped: Boolean(mailResult.skipped),
    status,
  });
}
