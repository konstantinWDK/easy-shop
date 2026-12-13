import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateRequestCsrf } from "@/lib/auth-server";
import { evaluateCoupon, priceCart, SHIPPING_COST_INCL } from "@/lib/cart";
import { roundCents } from "@/lib/pricing";

const Schema = z.object({
  csrfToken: z.string().min(10),
  code: z.string().min(1).max(40),
  email: z.string().email().max(255).optional().or(z.literal("")),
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

/** Vista previa de un cupón en el carrito. El descuento definitivo se recalcula al pagar. */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
  // Límite bajo para que no se puedan probar códigos a fuerza bruta.
  if (!checkRateLimit(`coupon:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429 });
  }
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateRequestCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }
  const cart = await priceCart(parsed.data.items);
  const res = await evaluateCoupon(parsed.data.code, cart, parsed.data.email || null);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({
    ok: true,
    code: res.rule.code,
    name: res.rule.name,
    description: res.rule.description,
    note: res.note ?? null,
    productsIncl: cart.productsIncl,
    shippingIncl: SHIPPING_COST_INCL,
    discountIncl: res.discountIncl,
    totalIncl: roundCents(res.totalIncl + SHIPPING_COST_INCL),
  });
}
