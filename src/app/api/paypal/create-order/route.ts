import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateRequestCsrf } from "@/lib/auth-server";
import { normalizeCode } from "@/lib/cart";
import { clientIp, quoteCheckout } from "@/lib/payments/checkout";
import { getPayPalConfig, newSessionId, paypalCreateOrder } from "@/lib/payments/paypal";

const Schema = z.object({
  csrfToken: z.string().min(10),
  couponCode: z.string().max(40).optional(),
  email: z.string().email().max(255).optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive().optional(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(50),
});

/**
 * Paso 1 del pago: calcula el importe en el servidor, lo guarda en una sesión de pago
 * y crea la orden en PayPal con ese importe. El navegador nunca decide cuánto se cobra.
 */
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`paypal-create:${clientIp(req.headers)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Carrito inválido." }, { status: 400 });
  if (!validateRequestCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "La sesión ha caducado. Recarga la página." }, { status: 403 });
  }

  const cfg = getPayPalConfig();
  if (!cfg) {
    console.error("[paypal] Pago no disponible: faltan credenciales para el modo actual");
    return NextResponse.json({ error: "El pago con PayPal no está disponible ahora mismo." }, { status: 503 });
  }

  try {
    const quote = await quoteCheckout(parsed.data.items, parsed.data.couponCode, parsed.data.email);
    if (!quote.ok) {
      return NextResponse.json({ error: quote.error, couponError: Boolean(quote.couponError) }, { status: 400 });
    }
    if (quote.totalIncl < 0.01) {
      return NextResponse.json({ error: "El total del pedido debe ser mayor que 0 €." }, { status: 400 });
    }

    const session = await prisma.checkoutSession.create({
      data: {
        id: newSessionId(),
        provider: "paypal",
        testMode: cfg.mode === "sandbox",
        amount: quote.totalIncl,
        items: quote.cart.lines.map((l) => ({ productId: l.productId, variantId: l.variantId ?? undefined, quantity: l.quantity })),
        couponCode: quote.rule ? normalizeCode(quote.rule.code) : null,
        email: parsed.data.email?.toLowerCase() || null,
      },
    });

    const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "Easy Shop";
    const order = await paypalCreateOrder(cfg, {
      amount: quote.totalIncl,
      customId: session.id,
      description: `Pedido ${storeName} (${quote.cart.lines.length} producto${quote.cart.lines.length === 1 ? "" : "s"})`,
    });
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { providerOrderId: order.id } });

    return NextResponse.json({
      paypalOrderId: order.id,
      totalTaxIncl: quote.totalIncl.toFixed(2),
      discountIncl: quote.discountIncl,
      testMode: cfg.mode === "sandbox",
    });
  } catch (err) {
    console.error("[paypal] create-order:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se pudo iniciar el pago con PayPal. Inténtalo de nuevo." }, { status: 502 });
  }
}
