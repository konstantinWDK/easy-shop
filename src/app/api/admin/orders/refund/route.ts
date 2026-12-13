import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { refundOnline } from "@/lib/payments";
import { getPayPalConfig, paypalGetOrder } from "@/lib/payments/paypal";
import { sendMail } from "@/lib/mailer";
import { refundEmail } from "@/lib/email-templates";

const RefundSchema = z.object({
  csrfToken: z.string().min(10),
  orderId: z.number().int().positive(),
  amount: z.number().positive().max(100000),
  reason: z.string().max(2000).optional(),
  /** gateway: devuelve el dinero por la pasarela. manual: solo lo registra (hecho fuera). */
  mode: z.enum(["gateway", "manual"]),
  paymentId: z.number().int().positive().optional(),
  notifyCustomer: z.boolean().optional(),
  updateState: z.boolean().optional(),
});

/** Estados de PrestaShop: 7 = Reembolsado, 26 = Reembolso parcial. */
const STATE_REFUNDED = 7;
const STATE_PARTIAL_REFUND = 26;

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-refund:${clientIp}`, 10, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const parsed = RefundSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }
  const input = parsed.data;
  const amount = Math.round(input.amount * 100) / 100;
  const employeeId = Number.isFinite(Number(session.sub)) ? Number(session.sub) : null;

  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: {
      payments: { orderBy: { createdAt: "asc" } },
      refunds: true,
      customer: { select: { firstName: true, email: true } },
    },
  });
  if (!order) return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });

  const paid = Number(order.totalPaidTaxIncl);
  const refunded = order.refunds
    .filter((r) => r.status !== "FAILED" && r.status !== "CANCELLED")
    .reduce((sum, r) => sum + Number(r.amount), 0);
  const available = Math.round((paid - refunded) * 100) / 100;
  if (amount > available + 0.001) {
    return NextResponse.json(
      { error: `Solo quedan ${available.toFixed(2)} € por reembolsar en este pedido.` },
      { status: 400 }
    );
  }

  const online = (p: (typeof order.payments)[number]) => (p.provider === "paypal" || p.provider === "stripe") && Boolean(p.transactionId);
  let payment = input.paymentId
    ? order.payments.find((p) => p.id === input.paymentId) ?? null
    : order.payments.find(online) ?? order.payments[0] ?? null;

  let provider = "manual";
  let providerRefundId: string | null = null;
  let status = "COMPLETED";

  if (input.mode === "gateway") {
    // Pedidos de la v2 sin el ID de captura guardado: se busca en PayPal.
    if (!payment && order.paypalOrderId) {
      const cfg = getPayPalConfig(order.testMode ? "sandbox" : "live");
      try {
        const pp = cfg ? await paypalGetOrder(cfg, order.paypalOrderId) : null;
        if (pp?.captureId) {
          payment = await prisma.orderPayment.create({
            data: { orderId: order.id, provider: "paypal", method: order.paymentMethod, transactionId: pp.captureId, amount: paid, testMode: order.testMode },
          });
        }
      } catch {
        return NextResponse.json({ error: "No se pudo consultar el pago en PayPal." }, { status: 502 });
      }
    }
    if (!payment || !online(payment)) {
      return NextResponse.json(
        { error: "Este pago no se puede devolver desde la tienda (sin ID de transacción o pasarela antigua). Hazlo en su panel y regístralo como manual." },
        { status: 400 }
      );
    }
    try {
      const result = await refundOnline({
        provider: payment.provider,
        testMode: payment.testMode,
        transactionId: payment.transactionId!,
        amount,
        note: input.reason ? `Pedido ${order.reference}: ${input.reason}` : `Pedido ${order.reference}`,
        // Mismo pedido + nº de reembolso + importe → un doble clic no reembolsa dos veces.
        requestId: `jm-refund-${order.id}-${order.refunds.length + 1}-${Math.round(amount * 100)}`,
      });
      provider = payment.provider;
      providerRefundId = result.id;
      status = result.status;
    } catch (err) {
      await prisma.orderRefund.create({
        data: {
          orderId: order.id,
          paymentId: payment.id,
          amount,
          reason: `${input.reason || ""}\n[Error] ${(err as Error).message}`.trim(),
          provider: payment.provider,
          status: "FAILED",
          employeeId,
        },
      });
      return NextResponse.json({ error: `La pasarela rechazó el reembolso: ${(err as Error).message}` }, { status: 502 });
    }
  }

  const full = amount >= available - 0.001;
  const refund = await prisma.$transaction(async (tx) => {
    const created = await tx.orderRefund.create({
      data: {
        orderId: order.id,
        paymentId: payment?.id ?? null,
        amount,
        reason: input.reason || null,
        provider,
        providerRefundId,
        status,
        employeeId,
      },
    });
    if (payment && provider !== "manual") {
      await tx.orderPayment.update({ where: { id: payment.id }, data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
    }
    if (input.updateState !== false) {
      const state = await tx.orderState.findFirst({
        where: { legacyId: full ? STATE_REFUNDED : STATE_PARTIAL_REFUND },
        select: { id: true },
      });
      if (state) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            stateId: state.id,
            history: { create: { stateId: state.id, employeeId, note: `Reembolso ${amount.toFixed(2)} €` } },
          },
        });
      }
    }
    return created;
  });

  let emailSent = false;
  if (input.notifyCustomer && order.customer?.email) {
    const mail = refundEmail({
      firstName: order.customer.firstName,
      reference: order.reference,
      amount,
      full,
      method: payment?.method || order.paymentMethod,
      reason: input.reason,
    });
    emailSent = (await sendMail({ to: order.customer.email, ...mail, log: { kind: "refund", orderId: order.id } })).ok;
  }

  return NextResponse.json({ ok: true, refundId: refund.id, status, providerRefundId, emailSent });
}
