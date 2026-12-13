import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCustomerSession, validateSessionCsrf } from "@/lib/auth-server";
import { sendMail, getSiteUrl } from "@/lib/mailer";
import { escapeHtml } from "@/lib/email-templates";

const InvoiceReqSchema = z.object({
  orderId: z.number().int().positive(),
  csrfToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`cust-inv-req:${clientIp}`, 10, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes. Espera un minuto." }, { status: 429 });
  }

  const session = getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = InvoiceReqSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }
    if (!validateSessionCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const customerId = Number(session.sub);
    if (!Number.isFinite(customerId)) {
      return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
    }

    const order = await prisma.order.findFirst({
      where: { id: parsed.data.orderId, customerId },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        invoices: { take: 1 },
      },
    });
    if (!order || !order.customer) {
      return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
    }
    if (order.invoices.length > 0) {
      return NextResponse.json({ error: "Este pedido ya tiene factura emitida." }, { status: 409 });
    }

    const existingReq = await prisma.customerThread.findFirst({
      where: {
        orderId: order.id,
        subject: { startsWith: "Solicitud de factura" },
      },
      select: { id: true },
    });
    if (existingReq) {
      return NextResponse.json({ ok: true, alreadyRequested: true, threadId: existingReq.id });
    }

    const emailLower = order.customer.email.trim().toLowerCase();
    const fullName = `${order.customer.firstName} ${order.customer.lastName}`.trim();
    const subject = `Solicitud de factura · Pedido ${order.reference}`;
    const body = `Hola, solicito la emisión de la factura correspondiente al pedido ${order.reference}.`;

    const thread = await prisma.customerThread.create({
      data: {
        customerId: order.customer.id,
        orderId: order.id,
        email: emailLower,
        channel: "web",
        subject,
        token: crypto.randomBytes(20).toString("hex"),
        status: "open",
        lastAuthorType: "CUSTOMER",
        lastMessageAt: new Date(),
        messages: {
          create: {
            authorType: "CUSTOMER",
            body,
            isRead: false,
          },
        },
      },
    });

    const siteUrl = getSiteUrl();
    const adminPath = process.env.ADMIN_BASE_PATH || "/admin";

    await sendMail({
      to: process.env.CONTACT_EMAIL || "info@example.com",
      subject: `[Factura solicitada] Pedido ${order.reference}`,
      html: [
        `<p><strong>Un cliente ha solicitado factura desde su cuenta</strong></p>`,
        `<p><strong>Cliente:</strong> ${escapeHtml(fullName)} (${escapeHtml(emailLower)})<br>`,
        `<strong>Pedido:</strong> ${escapeHtml(order.reference)}</p>`,
        `<p><a href="${siteUrl}${adminPath}/orders/${order.id}">Abrir pedido para emitir factura →</a></p>`,
      ].join("\n"),
      text: `Solicitud de factura\nCliente: ${fullName} (${emailLower})\nPedido: ${order.reference}\nAbrir pedido: ${siteUrl}${adminPath}/orders/${order.id}`,
      replyTo: emailLower,
      log: { kind: "other", customerId: order.customer.id, orderId: order.id, threadId: thread.id },
    });

    return NextResponse.json({ ok: true, threadId: thread.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar la solicitud de factura." }, { status: 500 });
  }
}
