import crypto from "crypto";
import { prisma } from "../prisma";
import { evaluateCoupon, priceCart, SHIPPING_COST_EXCL, SHIPPING_COST_INCL, type CartItemInput, type PricedCart } from "../cart";
import { roundCents } from "../pricing";

/** Mensaje para el cliente si el carrito no se puede pagar; null si todo está bien. */
export function cartProblem(cart: PricedCart): string | null {
  if (!cart.lines.length) return "Tu carrito está vacío.";
  if (cart.dropped > 0) return "Algún producto del carrito ya no está disponible. Revisa tu carrito.";
  if (cart.outOfStock.length) return `Sin stock suficiente: ${cart.outOfStock.slice(0, 3).join(", ")}. Ajusta la cantidad.`;
  return null;
}

/** Calcula el importe a cobrar (carrito + cupón) en el servidor. */
export async function quoteCheckout(items: CartItemInput[], couponCode?: string | null, email?: string | null) {
  const cart = await priceCart(items);
  const problem = cartProblem(cart);
  if (problem) return { ok: false as const, error: problem };
  if (couponCode) {
    const c = await evaluateCoupon(couponCode, cart, email);
    if (!c.ok) return { ok: false as const, error: c.error, couponError: true };
    return {
      ok: true as const,
      cart,
      shippingIncl: SHIPPING_COST_INCL,
      shippingExcl: SHIPPING_COST_EXCL,
      totalIncl: roundCents(c.totalIncl + SHIPPING_COST_INCL),
      totalExcl: roundCents(c.totalExcl + SHIPPING_COST_EXCL),
      discountIncl: c.discountIncl,
      discountExcl: c.discountExcl,
      rule: { id: c.rule.id, code: c.rule.code, name: c.rule.name },
    };
  }
  return {
    ok: true as const,
    cart,
    shippingIncl: SHIPPING_COST_INCL,
    shippingExcl: SHIPPING_COST_EXCL,
    totalIncl: roundCents(cart.productsIncl + SHIPPING_COST_INCL),
    totalExcl: roundCents(cart.productsExcl + SHIPPING_COST_EXCL),
    discountIncl: 0,
    discountExcl: 0,
    rule: null,
  };
}

/** Referencia de pedido aleatoria y única (JM + 7 caracteres sin ambiguos). */
export async function newOrderReference(): Promise<string> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 10; i++) {
    const bytes = crypto.randomBytes(7);
    const ref = "JM" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    if (!(await prisma.order.findFirst({ where: { reference: ref }, select: { id: true } }))) return ref;
  }
  throw new Error("No se pudo generar una referencia de pedido única");
}

/** IP del cliente para límites de peticiones (el proxy de confianza añade la última). */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    return parts[parts.length - 1] || "0.0.0.0";
  }
  return headers.get("x-real-ip") || "0.0.0.0";
}
