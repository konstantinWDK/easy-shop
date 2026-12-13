import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { sendMail } from "@/lib/mailer";
import { orderStatusEmail } from "@/lib/email-templates";
import { fillTemplate, orderVars, renderTemplatedEmail } from "@/lib/order-templates";
import { touchThread } from "@/lib/support";

const OrderUpdateSchema = z.object({
  csrfToken: z.string().min(10),
  orderId: z.number().int().positive(),
  stateId: z.number().int().positive().optional(),
  shippingNumber: z.string().max(64).optional(),
  notifyCustomer: z.boolean().optional(),
  supplierOrderId: z.string().max(64).optional(),
  supplierCarrier: z.string().max(64).optional(),
  supplierTrackingNumber: z.string().max(128).optional(),
  supplierTrackingUrl: z.string().max(512).optional(),
  autoTrackingNotify: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-orders:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = OrderUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }

    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const before = await prisma.order.findUnique({
      where: { id: parsed.data.orderId },
      select: { stateId: true, shippingNumber: true },
    });
    if (!before) {
      return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
    }

    const employeeId = Number(session.sub);
    const stateChanged = parsed.data.stateId !== undefined && parsed.data.stateId !== before.stateId;

    const hasSupplier = parsed.data.supplierOrderId !== undefined;
    const updated = await prisma.order.update({
      where: { id: parsed.data.orderId },
      data: {
        stateId: parsed.data.stateId,
        shippingNumber: parsed.data.shippingNumber ?? undefined,
        ...(hasSupplier
          ? {
              supplierOrderId: parsed.data.supplierOrderId || null,
              supplierCarrier: parsed.data.supplierCarrier || null,
              supplierTrackingNumber: parsed.data.supplierTrackingNumber || null,
              supplierTrackingUrl: parsed.data.supplierTrackingUrl || null,
              supplierSource: parsed.data.supplierOrderId ? "aliexpress" : null,
            }
          : {}),
        ...(typeof parsed.data.autoTrackingNotify === "boolean"
          ? { autoTrackingNotify: parsed.data.autoTrackingNotify }
          : {}),
        ...(stateChanged
          ? {
              history: {
                create: {
                  stateId: parsed.data.stateId!,
                  employeeId: Number.isFinite(employeeId) ? employeeId : null,
                },
              },
            }
          : {}),
      },
      include: {
        state: { select: { name: true, emailSubject: true, emailBody: true } },
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    });

    let emailSent = false;
    if (parsed.data.notifyCustomer && stateChanged && updated.customer?.email) {
      // Si el estado tiene plantilla propia se usa; si no, el aviso genérico.
      const mail =
        updated.state?.emailBody
          ? (() => {
              const vars = orderVars(updated);
              return renderTemplatedEmail({
                subject: fillTemplate(updated.state.emailSubject || `{shop_name}: ${updated.state.name} – pedido {order_name}`, vars),
                body: fillTemplate(updated.state.emailBody, vars),
              });
            })()
          : orderStatusEmail({
              firstName: updated.customer.firstName,
              reference: updated.reference,
              stateName: updated.state?.name || "Actualizado",
              shippingNumber: updated.shippingNumber,
            });
      const existingThread = await prisma.customerThread.findFirst({
        where: { orderId: updated.id },
        orderBy: { updatedAt: "desc" },
        select: { id: true },
      });
      const thread =
        existingThread ??
        (await prisma.customerThread.create({
          data: {
            orderId: updated.id,
            customerId: updated.customer.id,
            email: updated.customer.email,
            status: "pending1",
            subject: mail.subject,
          },
          select: { id: true },
        }));

      const res = await sendMail({
        to: updated.customer.email,
        ...mail,
        log: { kind: "order_state", orderId: updated.id, customerId: updated.customer.id, threadId: thread.id },
      });
      emailSent = res.ok;

      await prisma.customerMessage.create({
        data: {
          threadId: thread.id,
          employeeId: Number.isFinite(employeeId) ? employeeId : null,
          authorType: "STAFF",
          body: mail.text,
          emailMessageId: res.messageId || null,
          isRead: true,
        },
      });
      await touchThread(prisma, thread.id);
    }

    return NextResponse.json({ ok: true, orderId: updated.id, emailSent });
  } catch {
    return NextResponse.json({ error: "Error actualizando el pedido." }, { status: 500 });
  }
}
