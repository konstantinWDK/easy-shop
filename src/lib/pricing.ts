/**
 * Cálculo único de precios para mostrar y cobrar.
 * `price` y `priceImpact` se guardan SIN IVA (6 decimales); el PVP que ve y paga el cliente
 * se redondea a céntimos una sola vez, y la base imponible se obtiene a partir de ese PVP.
 * Así el importe cobrado coincide siempre con el mostrado (p. ej. 12,99 € y no 13,00 €).
 */
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

export function unitPrices(basePriceExcl: number, priceImpactExcl: number, taxRate: number) {
  const rate = 1 + (Number.isFinite(taxRate) ? taxRate : 21) / 100;
  const unitIncl = r2((basePriceExcl + priceImpactExcl) * rate);
  return { unitIncl, unitExcl: r6(unitIncl / rate), taxRate: (rate - 1) * 100 };
}

export function lineTotals(unitIncl: number, quantity: number, taxRate: number) {
  const totalIncl = r2(unitIncl * quantity);
  return { totalIncl, totalExcl: r2(totalIncl / (1 + taxRate / 100)) };
}

export { r2 as roundCents };

/**
 * Margen por defecto de la tienda: PVP (con IVA) = coste × PRICE_MARKUP.
 * 2,5 = coste + 150 %. Configurable con NEXT_PUBLIC_PRICE_MARKUP (se fija al compilar).
 * Lo usan el editor del admin y la app de agentes (que tiene su propio PRICE_MARKUP).
 */
export const PRICE_MARKUP = Number(process.env.NEXT_PUBLIC_PRICE_MARKUP || 2.5);
export const PRICE_MARKUP_PCT = Math.round((PRICE_MARKUP - 1) * 100);
export const pvpFromCost = (cost: number) => r2(cost * PRICE_MARKUP);

/** Rebaja aplicable a un producto (se puede pasar al navegador para calcular el precio de cada combinación). */
export interface SaleRule {
  id: number;
  name: string;
  type: "percent" | "amount";
  /** % o euros con IVA por unidad */
  value: number;
  endsAt: string | null;
}

/**
 * PVP con la rebaja aplicada. `regularIncl` es el PVP normal (con IVA, ya redondeado).
 * Es la misma función para mostrar y para cobrar, así que el precio tachado y el cobrado siempre cuadran.
 */
export function saleUnitIncl(regularIncl: number, rule: SaleRule | null | undefined): number {
  if (!rule || !(rule.value > 0)) return regularIncl;
  const v = rule.type === "amount" ? regularIncl - rule.value : regularIncl * (1 - Math.min(rule.value, 95) / 100);
  return Math.max(0.01, Math.min(regularIncl, r2(v)));
}

/** Precio normal y rebajado de una unidad (sin IVA en la entrada, con IVA en la salida). */
export function displayPrices(basePriceExcl: number, priceImpactExcl: number, taxRate: number, rule?: SaleRule | null) {
  const { unitIncl: regularIncl } = unitPrices(basePriceExcl, priceImpactExcl, taxRate);
  const finalIncl = saleUnitIncl(regularIncl, rule);
  const percentOff = finalIncl < regularIncl ? Math.round((1 - finalIncl / regularIncl) * 100) : 0;
  return { regularIncl, finalIncl, percentOff, onSale: finalIncl < regularIncl };
}

/** «12,99» */
export const fmtEur = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
