import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateRequestCsrf } from "@/lib/auth-server";
import { withInvoiceNumber } from "@/lib/invoice";
import { sendMail } from "@/lib/mailer";
import { orderConfirmationEmail } from "@/lib/email-templates";
import type { CartItemInput } from "@/lib/cart";
import { clientIp, newOrderReference, quoteCheckout } from "@/lib/payments/checkout";
import { getPayPalConfig, paypalCaptureOrder, paypalGetOrder, PayPalApiError } from "@/lib/payments/paypal";

const Schema = z.object({
  csrfToken: z.string().min(10),
  paypalOrderId: z.string().min(8).max(40),
  customer: z.object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(6).max(32),
    dni: z.string().trim().max(20).optional().default(""),
    address1: z.string().trim().min(3).max(128),
    postcode: z.string().trim().min(2).max(16),
    city: z.string().trim().min(2).max(64),
    state: z.string().trim().max(100).optional().default(""),
    country: z.string().trim().min(2).max(100).optional().default("España"),
  }),
});

/** Estados de PrestaShop: 2 = Pago aceptado, 22 = Esperando el pago con PayPal. */
const STATE_PAID = 2;
const STATE_PENDING = 22;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Paso 2 del pago, tras aprobarlo el cliente en PayPal:
 * 1) solo acepta órdenes creadas por esta tienda (sesión de pago),
 * 2) comprueba en PayPal importe, moneda y sesión ANTES de cobrar,
 * 3) captura de forma idempotente y 4) crea el pedido con lo guardado en la sesión.
 */
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`paypal-capture:${clientIp(req.headers)}`, 15, 60_000)) {
    return fail("Demasiadas solicitudes.", 429);
  }
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Revisa tus datos de envío.");
  if (!validateRequestCsrf(parsed.data.csrfToken)) return fail("La sesión ha caducado. Recarga la página.", 403);
  const { paypalOrderId, customer: cust } = parsed.data;
  const email = cust.email.toLowerCase();

  const session = await prisma.checkoutSession.findUnique({ where: { providerOrderId: paypalOrderId } });
  if (!session || session.provider !== "paypal") return fail("Pago no reconocido por la tienda.");

  // Idempotencia: si ya se creó el pedido, se devuelve el mismo.
  if (session.status === "CAPTURED" && session.orderId) {
    const done = await prisma.order.findUnique({ where: { id: session.orderId }, include: { invoices: { select: { number: true } } } });
    if (done)
      return NextResponse.json({ ok: true, alreadyProcessed: true, orderId: done.id, reference: done.reference, invoiceNumber: done.invoices[0]?.number ?? null });
  }
  if (session.status === "FAILED") return fail("Este pago no se pudo completar. Vuelve a intentarlo desde el carrito.");

  const cfg = getPayPalConfig(session.testMode ? "sandbox" : "live");
  if (!cfg) return fail("El pago con PayPal no está disponible ahora mismo.", 503);
  const expected = Number(session.amount);

  // 1) Recalcular con los datos guardados (no con lo que mande el navegador).
  const quote = await quoteCheckout(session.items as unknown as CartItemInput[], session.couponCode, email);
  if (!quote.ok) {
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "FAILED", error: quote.error } });
    return NextResponse.json({ error: quote.error, couponError: Boolean(quote.couponError) }, { status: 400 });
  }
  if (Math.abs(quote.totalIncl - expected) > 0.001) {
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "FAILED", error: "importe cambiado" } });
    return fail("El precio del carrito ha cambiado. Vuelve a pulsar pagar para ver el total actualizado.");
  }

  // 2) Comprobar la orden en PayPal antes de cobrar.
  let ppOrder;
  try {
    ppOrder = await paypalGetOrder(cfg, paypalOrderId);
  } catch {
    return fail("No se pudo comprobar el pago con PayPal. Inténtalo de nuevo.", 502);
  }
  if (ppOrder.customId !== session.id || ppOrder.currency !== "EUR" || Math.abs(ppOrder.amount - expected) > 0.001) {
    console.error(`[paypal] Orden ${paypalOrderId} no coincide con la sesión ${session.id}: ${ppOrder.amount} ${ppOrder.currency} custom=${ppOrder.customId}`);
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "FAILED", error: "orden no coincide" } });
    return fail("El pago no coincide con el pedido.");
  }
  if (ppOrder.status !== "APPROVED" && ppOrder.status !== "COMPLETED") {
    return fail("El pago aún no está aprobado en PayPal.");
  }

  // 3) Cobro (idempotente por sesión).
  let capture = ppOrder;
  if (ppOrder.status !== "COMPLETED") {
    try {
      capture = await paypalCaptureOrder(cfg, paypalOrderId, session.id);
    } catch (err) {
      const issue = err instanceof PayPalApiError ? err.issue : undefined;
      if (issue === "INSTRUMENT_DECLINED") {
        // El cliente puede elegir otra tarjeta/cuenta en la ventana de PayPal y reintentar.
        return NextResponse.json({ error: "PayPal ha rechazado el método de pago. Prueba con otro.", retry: true }, { status: 402 });
      }
      await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "FAILED", error: issue || "error al capturar" } });
      return fail("No se pudo completar el pago con PayPal. No se te ha cobrado.", 502);
    }
  }
  const captureOk = capture.captureStatus === "COMPLETED" || capture.captureStatus === "PENDING";
  if (!capture.captureId || !captureOk) {
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "FAILED", error: `captura ${capture.captureStatus}` } });
    return fail("PayPal no ha aceptado el pago. No se te ha cobrado.", 402);
  }
  if (Math.abs(capture.amount - expected) > 0.001) {
    console.error(`[paypal] ⚠️ Capturado ${capture.amount} ≠ esperado ${expected} (captura ${capture.captureId}). Revisar y reembolsar.`);
  }

  // 4) Crear el pedido. Si algo falla aquí el dinero ya está cobrado: se registra para revisarlo.
  try {
    const pending = capture.captureStatus === "PENDING";
    const states = await prisma.orderState.findMany({ where: { legacyId: { in: [STATE_PAID, STATE_PENDING] } }, select: { id: true, legacyId: true } });
    const stateId = states.find((s) => s.legacyId === (pending ? STATE_PENDING : STATE_PAID))?.id ?? null;

    // Nunca se modifican los datos de una cuenta existente desde el checkout.
    const customer =
      (await prisma.customer.findUnique({ where: { email } })) ??
      (await prisma.customer.create({ data: { firstName: cust.firstName, lastName: cust.lastName, email, isGuest: true } }));
    const address = await prisma.address.create({
      data: {
        customerId: customer.id,
        alias: "Dirección de envío",
        firstName: cust.firstName,
        lastName: cust.lastName,
        dni: cust.dni || null,
        phone: cust.phone,
        address1: cust.address1,
        postcode: cust.postcode,
        city: cust.city,
        stateName: cust.state || null,
        countryName: cust.country || "España",
      },
    });
    const reference = await newOrderReference();
    const isCard = capture.fundingSource === "card";
    const method = isCard ? `Tarjeta${capture.cardBrand ? ` ${capture.cardBrand}` : ""} (PayPal)` : "PayPal";

    const build = async (tx: Prisma.TransactionClient, invoiceNumber: number | null) => {
      const created = await tx.order.create({
        data: {
          reference,
          customerId: customer.id,
          deliveryAddressId: address.id,
          invoiceAddressId: address.id,
          stateId,
          paymentMethod: session.testMode ? `${method} [PRUEBA SANDBOX]` : method,
          paymentModule: "paypal",
          paypalOrderId,
          testMode: session.testMode,
          totalProducts: quote.cart.productsExcl,
          totalProductsWt: quote.cart.productsIncl,
          totalShippingTaxExcl: quote.shippingExcl,
          totalShippingTaxIncl: quote.shippingIncl,
          totalDiscountsTaxExcl: quote.discountExcl,
          totalDiscountsTaxIncl: quote.discountIncl,
          totalPaidTaxExcl: quote.totalExcl,
          totalPaidTaxIncl: quote.totalIncl,
          totalPaidReal: capture.amount,
          invoiceNumber: invoiceNumber ?? 0,
          invoiceDate: invoiceNumber ? new Date() : null,
          valid: !pending && !session.testMode,
          items: {
            create: quote.cart.lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.productName,
              productReference: l.productReference,
              quantity: l.quantity,
              unitPriceTaxExcl: l.unitExcl,
              unitPriceTaxIncl: l.unitIncl,
              totalPriceTaxExcl: l.totalExcl,
              totalPriceTaxIncl: l.totalIncl,
              taxRate: l.taxRate,
            })),
          },
          payments: {
            create: {
              provider: "paypal",
              method,
              transactionId: capture.captureId,
              amount: capture.amount,
              status: capture.captureStatus || "COMPLETED",
              testMode: session.testMode,
              cardBrand: capture.cardBrand,
              cardLast4: capture.cardLast4,
            },
          },
          history: stateId ? { create: { stateId, note: pending ? "Pago pendiente de confirmar por PayPal" : "Pago recibido" } } : undefined,
          ...(quote.rule
            ? {
                cartRules: {
                  create: {
                    cartRuleId: quote.rule.id,
                    code: quote.rule.code,
                    name: quote.rule.name,
                    valueTaxIncl: quote.discountIncl,
                    valueTaxExcl: quote.discountExcl,
                    customerEmail: email,
                  },
                },
              }
            : {}),
          ...(invoiceNumber
            ? {
                invoices: {
                  create: {
                    number: invoiceNumber,
                    totalDiscountTaxExcl: quote.discountExcl,
                    totalDiscountTaxIncl: quote.discountIncl,
                    totalShippingTaxExcl: quote.shippingExcl,
                    totalShippingTaxIncl: quote.shippingIncl,
                    totalPaidTaxExcl: quote.totalExcl,
                    totalPaidTaxIncl: quote.totalIncl,
                    totalProducts: quote.cart.productsExcl,
                    totalProductsWt: quote.cart.productsIncl,
                  },
                },
              }
            : {}),
        },
      });
      if (quote.rule) {
        await tx.cartRule.updateMany({ where: { id: quote.rule.id, quantity: { gt: 0 } }, data: { quantity: { decrement: 1 } } });
      }
      for (const l of quote.cart.lines) {
        if (l.variantId) await tx.productVariant.update({ where: { id: l.variantId }, data: { stock: { decrement: l.quantity } } });
        await tx.product.update({ where: { id: l.productId }, data: { stock: { decrement: l.quantity } } });
      }
      await tx.checkoutSession.update({ where: { id: session.id }, data: { status: "CAPTURED", orderId: created.id, email } });
      return created;
    };

    // Pruebas (sandbox) y pagos pendientes: sin factura, para no gastar números de la serie.
    const order =
      session.testMode || pending
        ? await prisma.$transaction((tx) => build(tx, null))
        : await withInvoiceNumber(prisma, (tx, n) => build(tx, n));

    const promoDiscountIncl = Math.round(
      quote.cart.lines.reduce((acc, l) => {
        const listUnit = l.regularUnitIncl ?? l.originalUnitIncl ?? l.unitIncl;
        return listUnit > l.unitIncl + 0.005 ? acc + (listUnit - l.unitIncl) * l.quantity : acc;
      }, 0) * 100
    ) / 100;
    const confirmation = orderConfirmationEmail({
      firstName: cust.firstName,
      reference: order.reference,
      invoiceNumber: order.invoiceNumber || null,
      items: quote.cart.lines.map((l) => ({ name: l.productName, quantity: l.quantity, totalIncl: l.totalIncl })),
      subtotalIncl: Math.round((quote.cart.productsIncl + promoDiscountIncl) * 100) / 100,
      promoDiscountIncl,
      shippingIncl: quote.shippingIncl,
      totalIncl: quote.totalIncl,
      discount: quote.rule ? { code: quote.rule.code, amount: quote.discountIncl } : null,
    });
    const mail = await sendMail({
      to: email,
      subject: session.testMode ? `[PRUEBA] ${confirmation.subject}` : confirmation.subject,
      html: confirmation.html,
      text: confirmation.text,
      log: { kind: "order_confirmation", orderId: order.id, customerId: customer.id },
    });

    return NextResponse.json({
      ok: true,
      orderId: order.id,
      reference: order.reference,
      invoiceNumber: order.invoiceNumber || null,
      pending,
      testMode: session.testMode,
      emailSent: mail.ok,
    });
  } catch (err) {
    console.error(
      `[paypal] ⚠️ COBRADO SIN PEDIDO: captura ${capture.captureId} (${capture.amount} €) sesión ${session.id}:`,
      err instanceof Error ? err.message : err
    );
    await prisma.checkoutSession
      .update({ where: { id: session.id }, data: { status: "FAILED", error: `cobrado sin pedido: captura ${capture.captureId}` } })
      .catch(() => {});
    return fail("Hemos recibido tu pago pero no se pudo registrar el pedido. Te contactaremos; no vuelvas a pagar.", 500);
  }
}
