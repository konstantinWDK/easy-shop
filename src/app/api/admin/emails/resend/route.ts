import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAdminSession, validateRequestCsrf } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mailer";
import { orderConfirmationEmail, welcomeEmail } from "@/lib/email-templates";
import { renderTemplatedEmail } from "@/lib/order-templates";

const ResendSchema = z.object({
  emailLogId: z.number().int().positive(),
  csrfToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  const session = getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-email-resend:${clientIp}`, 30, 60_000)) {
    return NextResponse.json(
      { error: "Demasiadas peticiones. Espera un minuto." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = ResendSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }

    if (!validateRequestCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const log = await prisma.emailLog.findUnique({
      where: { id: parsed.data.emailLogId },
    });
    if (!log) {
      return NextResponse.json({ error: "Registro de email no encontrado." }, { status: 404 });
    }

    let subject = log.subject;
    let html = "";
    let text = log.bodyText || "";

    if (log.kind === "welcome" && log.customerId) {
      const customer = await prisma.customer.findUnique({
        where: { id: log.customerId },
        select: { firstName: true, email: true },
      });
      if (customer) {
        const w = welcomeEmail(customer.firstName, customer.email);
        subject = w.subject;
        html = w.html;
        text = w.text;
      }
    } else if (log.kind === "order_confirmation" && log.orderId) {
      const order = await prisma.order.findUnique({
        where: { id: log.orderId },
        include: {
          customer: { select: { firstName: true } },
          items: true,
          invoices: { take: 1, orderBy: { id: "asc" } },
          cartRules: { take: 1, orderBy: { id: "asc" } },
        },
      });
      if (order) {
        const discountAmount = Number(order.totalDiscountsTaxIncl || 0);
        const conf = orderConfirmationEmail({
          firstName: order.customer?.firstName || "cliente",
          reference: order.reference,
          invoiceNumber: order.invoices[0]?.number ?? null,
          items: order.items.map((it) => ({
            name: it.productName,
            quantity: it.quantity,
            totalIncl: Number(it.totalPriceTaxIncl),
          })),
          subtotalIncl: Number(order.totalProductsWt),
          shippingIncl: Number(order.totalShippingTaxIncl),
          totalIncl: Number(order.totalPaidTaxIncl),
          discount:
            discountAmount > 0
              ? { code: order.cartRules[0]?.code || "DESCUENTO", amount: discountAmount }
              : null,
        });
        subject = conf.subject;
        html = conf.html;
        text = conf.text;
      }
    }

    if (!html) {
      const templated = renderTemplatedEmail({
        subject: log.subject,
        body: log.bodyText || log.subject,
      });
      subject = templated.subject;
      html = templated.html;
      text = templated.text;
    }

    const result = await sendMail({
      to: log.to,
      subject,
      html,
      text,
      skipLog: true,
    });

    if (!result.ok) {
      await prisma.emailLog.update({
        where: { id: log.id },
        data: {
          status: result.skipped ? "SKIPPED" : "FAILED",
          error: result.error || "SMTP no configurado o error al enviar.",
        },
      });
      return NextResponse.json(
        { error: result.error || "No se pudo reenviar el correo." },
        { status: 500 }
      );
    }

    await prisma.emailLog.update({
      where: { id: log.id },
      data: {
        status: "SENT",
        error: null,
        messageId: result.messageId || log.messageId,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Error interno al reenviar el correo." },
      { status: 500 }
    );
  }
}
