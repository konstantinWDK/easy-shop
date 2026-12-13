import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { displayPrices, saleUnitIncl, unitPrices, type SaleRule } from "./pricing";

/**
 * Rebajas de catálogo activas (PriceDiscount). Una caché corta evita consultar la tabla en cada tarjeta;
 * al crear o cambiar una rebaja desde el admin se limpia con clearDiscountCache().
 */
type Db = PrismaClient | Prisma.TransactionClient;
type Row = SaleRule & { productId: number | null; categoryId: number | null };

let cache: { at: number; rows: Row[] } | null = null;
const TTL_MS = 30_000;

export function clearDiscountCache() {
  cache = null;
}

export async function activeDiscounts(db: Db = prisma): Promise<Row[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rows;
  const now = new Date();
  const list = await db.priceDiscount
    .findMany({
      where: {
        active: true,
        value: { gt: 0 },
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      },
    })
    .catch(() => []);
  const rows: Row[] = list.map((d) => ({
    id: d.id,
    name: d.name,
    type: d.type === "amount" ? "amount" : "percent",
    value: Number(d.value),
    endsAt: d.endsAt ? d.endsAt.toISOString() : null,
    productId: d.productId,
    categoryId: d.categoryId,
  }));
  cache = { at: Date.now(), rows };
  return rows;
}

/**
 * La rebaja que se aplica a un producto: la suya propia manda; si no tiene, la mejor de sus categorías.
 * (Como en PrestaShop, no se suman dos rebajas.)
 */
export function pickDiscount(
  rows: Row[],
  productId: number,
  categoryIds: Array<number | null | undefined>,
  regularIncl = 100
): SaleRule | null {
  const own = rows.filter((r) => r.productId === productId);
  const cats = new Set(categoryIds.filter((c): c is number => c != null));
  const pool = own.length
    ? own
    : rows.filter(
        (r) =>
          (r.productId == null && r.categoryId == null) ||
          (r.productId == null && r.categoryId != null && cats.has(r.categoryId))
      );
  if (!pool.length) return null;
  // la que deja el precio más bajo
  const best = pool.reduce((a, b) => (saleUnitIncl(regularIncl, b) < saleUnitIncl(regularIncl, a) ? b : a));
  return { id: best.id, name: best.name, type: best.type, value: best.value, endsAt: best.endsAt };
}

/** Datos de precio para una tarjeta de producto (precio final, anterior y % de descuento). */
export type CardPrice = { priceIncl: number; regularIncl: number; percentOff: number; onSale: boolean };

export async function cardPrices(
  items: Array<{ id: number; price: unknown; taxRate?: unknown; defaultCategoryId?: number | null; categories?: Array<{ categoryId: number }> }>,
  db: Db = prisma
): Promise<Map<number, CardPrice>> {
  const rows = await activeDiscounts(db);
  const out = new Map<number, CardPrice>();
  for (const p of items) {
    const regular = unitPrices(Number(p.price || 0), 0, Number(p.taxRate ?? 21)).unitIncl;
    const rule = pickDiscount(rows, p.id, [p.defaultCategoryId, ...(p.categories || []).map((c) => c.categoryId)], regular);
    const d = displayPrices(Number(p.price || 0), 0, Number(p.taxRate ?? 21), rule);
    out.set(p.id, { priceIncl: d.finalIncl, regularIncl: d.regularIncl, percentOff: d.percentOff, onSale: d.onSale });
  }
  return out;
}
