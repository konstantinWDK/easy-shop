import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { lineTotals, roundCents } from "./pricing";

/**
 * Promociones automáticas por cantidad (sin código): si el carrito lleva al
 * menos `minQty` unidades de productos de una categoría (o sus subcategorías),
 * todas esas unidades tienen un `percent` % de descuento.
 *
 * Se aplican en el servidor dentro de priceCart, así que lo que se muestra
 * (vía /api/cart/promotions) y lo que se cobra en PayPal siempre coincide.
 * No se suma a la rebaja de catálogo (gana el mejor precio). Los cupones se calculan
 * después, sobre los precios ya rebajados.
 *
 * Cada promoción se puede desactivar con su variable de entorno `env`=off.
 */
export interface Promotion {
  id: string;
  /** texto corto para el carrito */
  label: string;
  /** frase para banners */
  pitch: string;
  categorySlug: string;
  minQty: number;
  percent: number;
  env: string;
  startsAt?: string;
  endsAt?: string;
}

export const PROMOTIONS: Promotion[] = [];

export interface AppliedPromotion {
  id: string;
  label: string;
  percent: number;
  units: number;
  discountIncl: number;
}
export interface PromotionHint {
  id: string;
  label: string;
  percent: number;
  have: number;
  need: number;
  minQty: number;
}
/** Lo mínimo de una línea del carrito que necesita el motor de promociones. */
export interface PromoLine {
  productId: number;
  quantity: number;
  unitIncl: number;
  unitExcl: number;
  totalIncl: number;
  totalExcl: number;
  taxRate: number;
  originalUnitIncl?: number;
  /** PVP sin rebaja de catálogo (si la línea ya venía rebajada) */
  regularUnitIncl?: number;
  promoId?: string;
}

type Db = PrismaClient | Prisma.TransactionClient;
let cache: { at: number; ids: Map<string, Set<number>> } | null = null;

export function activePromotions(now = new Date()): Promotion[] {
  return PROMOTIONS.filter(
    (p) =>
      (process.env[p.env] || "").toLowerCase() !== "off" &&
      (!p.startsAt || new Date(p.startsAt) <= now) &&
      (!p.endsAt || new Date(p.endsAt) >= now)
  );
}

/** Categorías (con descendientes) de cada promoción, en memoria 5 minutos. */
export async function promotionCategoryIds(db: Db = prisma): Promise<Map<string, Set<number>>> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.ids;
  const cats = await db.category.findMany({ where: { active: true }, select: { id: true, parentId: true, slug: true } });
  const children = new Map<number, number[]>();
  for (const c of cats) if (c.parentId) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c.id]);
  const ids = new Map<string, Set<number>>();
  for (const p of PROMOTIONS) {
    const root = cats.find((c) => c.slug === p.categorySlug);
    const set = new Set<number>();
    const stack = root ? [root.id] : [];
    while (stack.length) {
      const id = stack.pop()!;
      if (set.has(id)) continue;
      set.add(id);
      stack.push(...(children.get(id) ?? []));
    }
    ids.set(p.id, set);
  }
  cache = { at: Date.now(), ids };
  return ids;
}

/** Promoción que afecta a un producto (por sus categorías), para banners. */
export async function promotionForCategories(categoryIds: Array<number | null | undefined>, db: Db = prisma): Promise<Promotion | null> {
  const ids = await promotionCategoryIds(db);
  for (const p of activePromotions()) {
    const set = ids.get(p.id);
    if (set && categoryIds.some((c) => c != null && set.has(c))) return p;
  }
  return null;
}

/**
 * Aplica las promociones a las líneas (las modifica: precio unitario y totales)
 * y devuelve lo aplicado y lo que falta para conseguir cada promoción.
 */
export async function applyPromotions(
  lines: PromoLine[],
  categoriesOf: Map<number, number[]>,
  db: Db = prisma
): Promise<{ applied: AppliedPromotion[]; hints: PromotionHint[] }> {
  const applied: AppliedPromotion[] = [];
  const hints: PromotionHint[] = [];
  const promos = activePromotions();
  if (!promos.length || !lines.length) return { applied, hints };
  const ids = await promotionCategoryIds(db);
  for (const p of promos) {
    const set = ids.get(p.id);
    if (!set?.size) continue;
    const matching = lines.filter((l) => !l.promoId && (categoriesOf.get(l.productId) ?? []).some((c) => set.has(c)));
    const units = matching.reduce((a, l) => a + l.quantity, 0);
    if (!units) continue;
    if (units < p.minQty) {
      hints.push({ id: p.id, label: p.label, percent: p.percent, have: units, need: p.minQty - units, minQty: p.minQty });
      continue;
    }
    let discount = 0;
    for (const l of matching) {
      const before = l.totalIncl;
      const rate = 1 + l.taxRate / 100;
      l.originalUnitIncl = l.unitIncl;
      // El % de la promoción se calcula sobre el PVP normal y no se suma a la rebaja de
      // catálogo: el coche se queda con el mejor de los dos precios.
      const list = l.regularUnitIncl ?? l.unitIncl;
      l.unitIncl = Math.min(l.unitIncl, roundCents(list * (1 - p.percent / 100)));
      l.unitExcl = Math.round((l.unitIncl / rate) * 1e6) / 1e6;
      const t = lineTotals(l.unitIncl, l.quantity, l.taxRate);
      l.totalIncl = t.totalIncl;
      l.totalExcl = t.totalExcl;
      l.promoId = p.id;
      discount += before - l.totalIncl;
    }
    applied.push({ id: p.id, label: p.label, percent: p.percent, units, discountIncl: roundCents(discount) });
  }
  return { applied, hints };
}
