import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { priceCart } from "@/lib/cart";
import { clientIp } from "@/lib/payments/checkout";
import { roundCents } from "@/lib/pricing";

export const dynamic = "force-dynamic";

const Schema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive().optional(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .max(50),
});

/**
 * Promociones automáticas del carrito (p. ej. Pack Cars), calculadas en el
 * servidor con el mismo priceCart que se usa al cobrar. Solo lectura.
 */
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`promos:${clientIp(req.headers)}`, 90, 60_000)) {
    return NextResponse.json({ error: "Demasiadas peticiones." }, { status: 429 });
  }
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!parsed.data.items.length) return NextResponse.json({ promotions: [], hints: [], discountIncl: 0 });
  const cart = await priceCart(parsed.data.items);
  return NextResponse.json({
    promotions: cart.promotions,
    hints: cart.promotionHints,
    discountIncl: roundCents(cart.promotions.reduce((a, p) => a + p.discountIncl, 0)),
    productsIncl: cart.productsIncl,
  });
}
