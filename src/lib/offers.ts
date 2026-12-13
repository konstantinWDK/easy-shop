/**
 * Ofertas de temporada que se anuncian en la portada.
 * La oferta en sí es un cupón (CartRule) de la base de datos: se activa, se pausa o se edita en
 * Admin › Descuentos, y el slide de la portada solo aparece mientras el cupón está activo y en fechas.
 */
export const BLACK_FRIDAY_CODE = "BLACKFRIDAY20";

export const BLACK_FRIDAY_DEFAULTS = {
  name: "Black Friday 2026 · 20 % en toda la tienda",
  code: BLACK_FRIDAY_CODE,
  description: "20 % en toda la tienda en pedidos desde 25 €. Un uso por cliente. Hasta el lunes 30 de noviembre (Cyber Monday).",
  reductionPercent: 20,
  minimumAmount: 25,
  quantityPerUser: 1,
  /** hasta el final del Cyber Monday (30/11/2026 23:59 hora de Madrid) */
  endsAt: "2026-11-30T22:59:59.000Z",
};
