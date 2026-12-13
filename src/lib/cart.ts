import type { CartRule, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { lineTotals, roundCents, saleUnitIncl, unitPrices } from "./pricing";
import { activeDiscounts, pickDiscount } from "./discounts";
import { applyPromotions, type AppliedPromotion, type PromotionHint } from "./promotions";

/**
 * Cálculo del carrito en el servidor (nunca se fía del navegador) y validación de cupones.
 * Lo usan la vista previa del cupón, la creación del pago en PayPal y la captura.
 */

export const SHIPPING_COST_INCL = 6;
export const SHIPPING_COST_EXCL = roundCents(SHIPPING_COST_INCL / 1.21);

export interface CartItemInput {
  productId: number;
  variantId?: number;
  quantity: number;
}

export interface PricedLine {
  productId: number;
  variantId: number | null;
  productName: string;
  productReference: string | null;
  quantity: number;
  unitExcl: number;
  unitIncl: number;
  totalExcl: number;
  totalIncl: number;
  taxRate: number;
  /** PVP normal antes de una rebaja de catálogo (solo si la hay) */
  regularUnitIncl?: number;
  discountName?: string;
  /** precio unitario antes de una promoción automática (p. ej. Pack Cars) */
  originalUnitIncl?: number;
  promoId?: string;
}

export interface PricedCart {
  lines: PricedLine[];
  productsExcl: number;
  productsIncl: number;
  /** productos que ya no están disponibles y se han quitado */
  dropped: number;
  /** nombres de productos sin stock suficiente (no se pueden comprar, como en PrestaShop) */
  outOfStock: string[];
  /** promociones automáticas aplicadas (ya descontadas en las líneas) */
  promotions: AppliedPromotion[];
  /** promociones a las que les faltan unidades */
  promotionHints: PromotionHint[];
}

export async function priceCart(items: CartItemInput[], db: PrismaClient | Prisma.TransactionClient = prisma): Promise<PricedCart> {
  const lines: PricedLine[] = [];
  let dropped = 0;
  const outOfStock: string[] = [];
  const categoriesOf = new Map<number, number[]>();
  const discountRows = await activeDiscounts(db);
  for (const item of items) {
    const product = await db.product.findUnique({
      where: { id: item.productId },
      include: { variants: true, categories: { select: { categoryId: true } } },
    });
    if (!product || !product.active || !product.availableForOrder) {
      dropped++;
      continue;
    }
    let impact = 0;
    let variantId: number | null = null;
    let available = product.stock;
    if (item.variantId) {
      const v = product.variants.find((x) => x.id === item.variantId);
      if (!v) {
        dropped++;
        continue;
      }
      impact = Number(v.priceImpact);
      variantId = v.id;
      available = v.stock;
    }
    if (available < item.quantity) outOfStock.push(product.name);
    categoriesOf.set(product.id, [product.defaultCategoryId, ...product.categories.map((c) => c.categoryId)].filter((c): c is number => c != null));
    const regular = unitPrices(Number(product.price), impact, Number(product.taxRate ?? 21));
    const taxRate = regular.taxRate;
    // Rebaja de catálogo (misma función que el precio que se muestra en la tienda)
    const rule = pickDiscount(discountRows, product.id, categoriesOf.get(product.id) || [], regular.unitIncl);
    const unitIncl = saleUnitIncl(regular.unitIncl, rule);
    const unitExcl = unitIncl === regular.unitIncl ? regular.unitExcl : Math.round((unitIncl / (1 + taxRate / 100)) * 1e6) / 1e6;
    const { totalIncl, totalExcl } = lineTotals(unitIncl, item.quantity, taxRate);
    lines.push({
      productId: product.id,
      variantId,
      productName: product.name,
      productReference: product.sku,
      quantity: item.quantity,
      unitExcl,
      unitIncl,
      totalExcl,
      totalIncl,
      taxRate,
      ...(rule && unitIncl < regular.unitIncl ? { regularUnitIncl: regular.unitIncl, discountName: rule.name } : {}),
    });
  }
  const promo = await applyPromotions(lines, categoriesOf, db);
  return {
    lines,
    productsExcl: roundCents(lines.reduce((a, l) => a + l.totalExcl, 0)),
    productsIncl: roundCents(lines.reduce((a, l) => a + l.totalIncl, 0)),
    dropped,
    outOfStock,
    promotions: promo.applied,
    promotionHints: promo.hints,
  };
}

/** Prefijo de los códigos personales del juego de la mascota (ver /api/mascot-game). */
export const MASCOT_GAME_PREFIX = "MAXI-";

export function normalizeCode(code: string | null | undefined): string {
  return (code || "").trim().toUpperCase().replace(/\s+/g, "");
}

/** Código que anuncia el bocadillo de Maxi (MASCOT_COUPON_CODE, por defecto MENOS-5); "" si está apagado. */
export function mascotCouponCode(): string {
  const raw = process.env.MASCOT_COUPON_CODE ?? "MENOS-5";
  return raw.trim().toLowerCase() === "off" ? "" : normalizeCode(raw);
}

/** PVP normal de una unidad: sin rebaja de catálogo ni promoción automática. */
const listUnitIncl = (l: PricedLine) => l.regularUnitIncl ?? l.originalUnitIncl ?? l.unitIncl;
/** % que ya tiene una línea respecto a su PVP normal (rebaja y/o Pack Cars). */
const lineOffPct = (l: PricedLine) => Math.round((1 - l.unitIncl / listUnitIncl(l)) * 100);

/**
 * Descuentos de Maxi: se queda el MEJOR de los dos, nunca se suman.
 * El precio con Maxi es su % sobre el PVP normal; si el producto ya está más barato
 * (rebaja o Pack Cars), Maxi no descuenta nada más en esa unidad.
 */
function maxiExtra(l: PricedLine, pct: number, units: number) {
  const withMaxi = roundCents(listUnitIncl(l) * (1 - pct / 100));
  return roundCents(Math.max(0, l.unitIncl - withMaxi) * units);
}

export type CouponResult =
  | { ok: true; rule: CartRule; discountIncl: number; discountExcl: number; totalIncl: number; totalExcl: number; note?: string }
  | { ok: false; error: string };

/**
 * Valida un cupón para un carrito ya calculado. `email` es obligatorio al pagar
 * (para el límite por cliente); en la vista previa puede faltar.
 */
export async function evaluateCoupon(
  rawCode: string,
  cart: PricedCart,
  email?: string | null,
  db: PrismaClient | Prisma.TransactionClient = prisma
): Promise<CouponResult> {
  const code = normalizeCode(rawCode);
  if (!code) return { ok: false, error: "Escribe un código." };
  const rule = await db.cartRule.findUnique({ where: { code } });
  const now = new Date();
  if (!rule || !rule.active) return { ok: false, error: "Este código no existe o no está activo." };
  if (rule.startsAt && rule.startsAt > now) return { ok: false, error: "Este código todavía no se puede usar." };
  if (rule.endsAt && rule.endsAt < now) return { ok: false, error: "Este código ha caducado." };
  if (rule.quantity <= 0) return { ok: false, error: "Este código ya se ha agotado." };
  if (!cart.lines.length) return { ok: false, error: "El carrito está vacío." };
  const min = Number(rule.minimumAmount);
  if (min > 0 && cart.productsIncl < min)
    return { ok: false, error: `Este código necesita un pedido mínimo de ${min.toFixed(2)} €.` };

  const mail = (email || "").trim().toLowerCase();
  if (rule.customerId) {
    if (!mail) return { ok: true, ...amounts(rule, cart) }; // se comprueba al pagar
    const owner = await db.customer.findUnique({ where: { id: rule.customerId }, select: { email: true } });
    if (!owner || owner.email.toLowerCase() !== mail) return { ok: false, error: "Este código es personal y no corresponde a tu email." };
  }
  // Descuentos de Maxi: el mejor entre el de Maxi y el que ya tenga el producto (no se suman)
  const pct = Number(rule.reductionPercent);
  let maxiDiscount: number | null = null;
  let note: string | undefined;
  if (code.startsWith(MASCOT_GAME_PREFIX)) {
    // Juego de Maxi: solo 1 unidad del producto encontrado
    const game = await db.mascotGame.findUnique({ where: { code } }).catch(() => null);
    if (!game) return { ok: false, error: "Este código no existe o no está activo." };
    const lines = cart.lines.filter((l) => l.productId === game.productId);
    if (!lines.length) return { ok: false, error: `Este código es solo para «${game.productName}». Añádelo al carrito para usarlo.` };
    const line = lines.reduce((a, b) => (listUnitIncl(b) > listUnitIncl(a) ? b : a));
    maxiDiscount = maxiExtra(line, pct, 1);
    if (maxiDiscount <= 0)
      return { ok: false, error: `«${game.productName}» ya tiene un descuento igual o mayor (-${lineOffPct(line)} %) que el de Maxi (-${pct} %), así que te quedas con ese.` };
    if (line.unitIncl < listUnitIncl(line)) note = `Maxi mejora la rebaja: -${pct} % sobre el precio normal en vez de -${lineOffPct(line)} %.`;
  } else if (code === mascotCouponCode() && pct > 0 && Number(rule.reductionAmount) <= 0) {
    // Código del bocadillo de Maxi: en cada producto, su % o la rebaja que ya tenga, la que sea mayor
    maxiDiscount = roundCents(cart.lines.reduce((a, l) => a + maxiExtra(l, pct, l.quantity), 0));
    if (maxiDiscount <= 0)
      return { ok: false, error: `Los productos de tu carrito ya tienen un descuento igual o mayor que el de Maxi (-${pct} %), así que te quedas con ese.` };
    if (cart.lines.some((l) => l.unitIncl < listUnitIncl(l)))
      note = `En los productos ya rebajados se aplica el descuento mayor (no los dos).`;
  }
  if (mail && rule.quantityPerUser > 0) {
    const used = await db.orderCartRule.count({ where: { cartRuleId: rule.id, customerEmail: mail } });
    if (used >= rule.quantityPerUser)
      return { ok: false, error: rule.quantityPerUser === 1 ? "Ya has usado este código." : "Ya has usado este código el máximo de veces." };
  }
  return { ok: true, ...amounts(rule, cart, cart.productsIncl, maxiDiscount), ...(note ? { note } : {}) };
}

/**
 * `baseIncl`: importe sobre el que se aplica el %; por defecto, todos los productos.
 * `fixedDiscountIncl`: descuento ya calculado (descuentos de Maxi), en lugar del % de la regla.
 */
function amounts(rule: CartRule, cart: PricedCart, baseIncl: number = cart.productsIncl, fixedDiscountIncl: number | null = null) {
  const pct = Number(rule.reductionPercent);
  const fixed = Number(rule.reductionAmount);
  let discountIncl = 0;
  if (fixedDiscountIncl != null) discountIncl = fixedDiscountIncl;
  else {
    if (pct > 0) discountIncl += roundCents((baseIncl * pct) / 100);
    if (fixed > 0) discountIncl += fixed;
  }
  discountIncl = Math.min(roundCents(discountIncl), cart.productsIncl);
  // Todos los productos llevan el mismo IVA; si hubiera varios, se prorratea por base.
  const ratio = cart.productsIncl > 0 ? cart.productsExcl / cart.productsIncl : 1;
  const discountExcl = roundCents(discountIncl * ratio);
  return {
    rule,
    discountIncl,
    discountExcl,
    totalIncl: roundCents(cart.productsIncl - discountIncl),
    totalExcl: roundCents(cart.productsExcl - discountExcl),
  };
}
