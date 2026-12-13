import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCustomerSession, validateSessionCsrf } from "@/lib/auth-server";
import { sendMail, getSiteUrl } from "@/lib/mailer";
import { escapeHtml } from "@/lib/email-templates";

const NewThreadSchema = z.object({
  csrfToken: z.string().min(10),
  orderId: z.number().int().positive().optional().nullable(),
  subject: z.string().trim().min(2, "Escribe un asunto.").max(200),
  message: z.string().trim().min(2, "Escribe tu mensaje.").max(5000),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`customer-crm-new:${clientIp}`, 15, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes. Espera un minuto." }, { status: 429 });
  }

  const session = getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = NewThreadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    if (!validateSessionCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const customerId = Number(session.sub);
    if (!Number.isFinite(customerId)) {
      return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, firstName: true, lastName: true, email: true, active: true, deleted: true },
    });
    if (!customer || !customer.active || customer.deleted) {
      return NextResponse.json({ error: "Cuenta no disponible." }, { status: 404 });
    }

    let validOrderId: number | null = null;
    let orderRef: string | null = null;
    if (parsed.data.orderId) {
      const order = await prisma.order.findFirst({
        where: { id: parsed.data.orderId, customerId: customer.id },
        select: { id: true, reference: true },
      });
      if (order) {
        validOrderId = order.id;
        orderRef = order.reference;
      }
    }

    const token = crypto.randomBytes(20).toString("hex");
    const emailLower = customer.email.trim().toLowerCase();

    const thread = await prisma.customerThread.create({
      data: {
        customerId: customer.id,
        orderId: validOrderId,
        email: emailLower,
        channel: "web",
        subject: parsed.data.subject,
        token,
        status: "open",
        lastAuthorType: "CUSTOMER",
        lastMessageAt: new Date(),
        messages: {
          create: {
            authorType: "CUSTOMER",
            body: parsed.data.message,
            isRead: false,
            ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
            userAgent: req.headers.get("user-agent")?.slice(0, 500) || null,
          },
        },
      },
    });

    const siteUrl = getSiteUrl();
    const adminPath = process.env.ADMIN_BASE_PATH || "/admin";
    const fullName = `${customer.firstName} ${customer.lastName}`.trim();

    await sendMail({
      to: process.env.CONTACT_EMAIL || "info@example.com",
      subject: `[Atención al Cliente] ${parsed.data.subject}${orderRef ? ` (${orderRef})` : ""}`,
      html: [
        `<p><strong>Nueva consulta desde Área Privada de Cliente</strong></p>`,
        `<p><strong>Cliente:</strong> ${escapeHtml(fullName)} (${escapeHtml(emailLower)})<br>`,
        orderRef ? `<strong>Pedido:</strong> ${escapeHtml(orderRef)}<br>` : "",
        `<strong>Asunto:</strong> ${escapeHtml(parsed.data.subject)}</p>`,
        `<p>${escapeHtml(parsed.data.message).replace(/\n/g, "<br>")}</p>`,
        `<hr>`,
        `<p><a href="${siteUrl}${adminPath}/crm/${thread.id}">Ver conversación en el panel</a></p>`,
      ].join("\n"),
      text: `Nueva consulta desde Área Privada\n\nCliente: ${fullName} (${emailLower})\n${orderRef ? `Pedido: ${orderRef}\n` : ""}Asunto: ${parsed.data.subject}\n\n${parsed.data.message}`,
      replyTo: emailLower,
      log: { kind: "other", customerId: customer.id, orderId: validOrderId, threadId: thread.id },
    });

    return NextResponse.json({ ok: true, threadId: thread.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo enviar la consulta." }, { status: 500 });
  }
}
