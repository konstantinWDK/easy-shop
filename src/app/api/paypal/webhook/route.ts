import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withInvoiceNumber } from "@/lib/invoice";
import { getPayPalConfig, paypalVerifyWebhook, type PayPalMode } from "@/lib/payments/paypal";

export const dynamic = "force-dynamic";

/**
 * Webhook de PayPal. Configúralo en developer.paypal.com → tu app → Webhooks con la URL
 *   https://example.com/api/paypal/webhook            (live)
 *   https://example.com/api/paypal/webhook?mode=sandbox (sandbox)
 * y los eventos PAYMENT.CAPTURE.COMPLETED, .DENIED, .REFUNDED, .REVERSED y CUSTOMER.DISPUTE.CREATED.
 * Copia el "Webhook ID" en PAYPAL_LIVE_WEBHOOK_ID / PAYPAL_SANDBOX_WEBHOOK_ID.
 */

const STATE = { PAID: 2, PAYMENT_ERROR: 8, REFUNDED: 7, PARTIAL_REFUND: 26 } as const;

async function stateId(legacyId: number) {
  return (await prisma.orderState.findFirst({ where: { legacyId }, select: { id: true } }))?.id ?? null;
}

function captureIdFromRefund(resource: any): string | null {
  const up = (resource?.links || []).find((l: any) => l.rel === "up")?.href || "";
  return up.match(/captures\/([A-Z0-9]+)/i)?.[1] || null;
}

export async function POST(req: NextRequest) {
  const mode: PayPalMode = req.nextUrl.searchParams.get("mode") === "sandbox" ? "sandbox" : "live";
  const cfg = getPayPalConfig(mode);
  if (!cfg?.webhookId) return NextResponse.json({ error: "webhook no configurado" }, { status: 503 });

  const raw = await req.text();
  if (raw.length > 200_000) return NextResponse.json({ error: "demasiado grande" }, { status: 413 });
  let verified = false;
  try {
    verified = await paypalVerifyWebhook(cfg, req.headers, raw);
  } catch {
    verified = false;
  }
  if (!verified) return NextResponse.json({ error: "firma no válida" }, { status: 400 });

  const event = JSON.parse(raw) as { id: string; event_type: string; resource: any };
  const resource = event.resource || {};
  const resourceId = String(resource.id || "");
  try {
    await prisma.paymentEvent.create({
      data: { id: event.id, provider: `paypal:${mode}`, type: event.event_type, resourceId, payload: event as unknown as Prisma.InputJsonValue },
    });
  } catch (e) {
    // Ya recibido antes: PayPal reintenta, se responde OK sin repetir nada.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return NextResponse.json({ ok: true, duplicate: true });
    throw e;
  }

  let note = "";
  try {
    const captureId =
      event.event_type === "PAYMENT.CAPTURE.REFUNDED" ? captureIdFromRefund(resource) : resource.id ? String(resource.id) : null;
    const payment = captureId
      ? await prisma.orderPayment.findFirst({
          where: { provider: "paypal", transactionId: captureId },
          include: { order: { select: { id: true, testMode: true, invoiceNumber: true, totalPaidTaxIncl: true, refunds: true } } },
        })
      : null;

    if (!payment) {
      note = "pago no encontrado en la tienda (puede ser de PrestaShop)";
    } else if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") {
      await prisma.orderPayment.update({ where: { id: payment.id }, data: { status: "COMPLETED" } });
      const paid = await stateId(STATE.PAID);
      const o = payment.order;
      const data = {
        valid: !o.testMode,
        ...(paid ? { stateId: paid, history: { create: { stateId: paid, note: "PayPal confirma el pago" } } } : {}),
      };
      if (!o.testMode && !o.invoiceNumber) {
        // Pago que estaba pendiente: ahora sí se emite factura.
        await withInvoiceNumber(prisma, async (tx, n) =>
          tx.order.update({
            where: { id: o.id },
            data: {
              ...data,
              invoiceNumber: n,
              invoiceDate: new Date(),
              invoices: { create: { number: n, totalPaidTaxIncl: o.totalPaidTaxIncl } },
            },
          })
        );
      } else {
        await prisma.order.update({ where: { id: o.id }, data });
      }
      note = "pago confirmado";
    } else if (event.event_type === "PAYMENT.CAPTURE.DENIED" || event.event_type === "PAYMENT.CAPTURE.DECLINED") {
      await prisma.orderPayment.update({ where: { id: payment.id }, data: { status: "DENIED" } });
      const err = await stateId(STATE.PAYMENT_ERROR);
      await prisma.order.update({
        where: { id: payment.order.id },
        data: { valid: false, ...(err ? { stateId: err, history: { create: { stateId: err, note: "PayPal ha denegado el pago" } } } : {}) },
      });
      note = "pago denegado";
    } else if (event.event_type === "PAYMENT.CAPTURE.REFUNDED") {
      const already = payment.order.refunds.some((r) => r.providerRefundId === resourceId);
      if (!already) {
        const amount = Number(resource.amount?.value || 0);
        const refundedBefore = payment.order.refunds
          .filter((r) => r.status !== "FAILED" && r.status !== "CANCELLED")
          .reduce((a, r) => a + Number(r.amount), 0);
        const full = refundedBefore + amount >= Number(payment.order.totalPaidTaxIncl) - 0.001;
        const st = await stateId(full ? STATE.REFUNDED : STATE.PARTIAL_REFUND);
        await prisma.$transaction([
          prisma.orderRefund.create({
            data: {
              orderId: payment.order.id,
              paymentId: payment.id,
              amount,
              provider: "paypal",
              providerRefundId: resourceId,
              status: String(resource.status || "COMPLETED"),
              reason: "Reembolso hecho desde el panel de PayPal",
            },
          }),
          prisma.orderPayment.update({ where: { id: payment.id }, data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" } }),
          prisma.order.update({
            where: { id: payment.order.id },
            data: st ? { stateId: st, history: { create: { stateId: st, note: `Reembolso PayPal ${amount.toFixed(2)} €` } } } : {},
          }),
        ]);
        note = `reembolso registrado ${amount}`;
      } else note = "reembolso ya registrado";
    } else if (event.event_type === "PAYMENT.CAPTURE.REVERSED") {
      await prisma.orderPayment.update({ where: { id: payment.id }, data: { status: "REVERSED" } });
      await prisma.order.update({
        where: { id: payment.order.id },
        data: { history: { create: { note: "⚠️ PayPal ha retrocedido el cobro (contracargo)" } } },
      });
      note = "cobro retrocedido";
    } else {
      note = "evento sin acción";
    }
    await prisma.paymentEvent.update({ where: { id: event.id }, data: { processed: true, error: note } });
  } catch (err) {
    console.error(`[paypal-webhook] ${event.event_type} ${event.id}:`, err instanceof Error ? err.message : err);
    await prisma.paymentEvent.update({ where: { id: event.id }, data: { error: String(err).slice(0, 500) } }).catch(() => {});
    // 500 → PayPal reintentará. Se borra el registro para que el reintento se procese.
    await prisma.paymentEvent.delete({ where: { id: event.id } }).catch(() => {});
    return NextResponse.json({ error: "error procesando" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
