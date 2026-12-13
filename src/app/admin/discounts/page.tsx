import React from "react";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { AdminDiscountsClient } from "@/components/AdminDiscountsClient";
import { PROMOTIONS, activePromotions } from "@/lib/promotions";
import { BLACK_FRIDAY_CODE } from "@/lib/offers";

export const dynamic = "force-dynamic";

export default async function AdminDiscountsPage() {
  const csrfToken = getOrCreateCsrfToken();

  // Rebajas de catálogo (base de datos): las mismas que aplica la tienda al mostrar y al cobrar
  const nowDate = new Date();
  const day = (d: Date | null) => (d ? d.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" }) : "");
  const catalogRules = (
    await prisma.priceDiscount
      .findMany({
        orderBy: [{ active: "desc" }, { createdAt: "desc" }],
        include: { product: { select: { id: true, name: true } }, category: { select: { name: true } } },
      })
      .catch(() => [])
  ).map((d) => ({
    id: d.id,
    name: d.name,
    target: d.product ? `Producto #${d.product.id}: ${d.product.name}` : d.category ? `Categoría: ${d.category.name}` : "Toda la tienda",
    reductionType: (d.type === "amount" ? "amount" : "percentage") as "amount" | "percentage",
    reductionValue: Number(d.value),
    active: d.active,
    live: d.active && (!d.startsAt || d.startsAt <= nowDate) && (!d.endsAt || d.endsAt > nowDate),
    startsAt: day(d.startsAt),
    endsAt: day(d.endsAt),
  }));

  // Los cupones viven en la base de datos (se importan de PrestaShop con npm run sync:catalog).
  const dbRules = await prisma.cartRule
    .findMany({ orderBy: [{ active: "desc" }, { endsAt: "desc" }], include: { _count: { select: { uses: true } } } })
    .catch(() => []);
  const cartRules = dbRules.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    description: r.description || `${r._count.uses} uso(s) en la tienda nueva`,
    reductionPercent: Number(r.reductionPercent),
    reductionAmount: Number(r.reductionAmount),
    minimumAmount: Number(r.minimumAmount),
    quantityAvailable: r.quantity,
    active: r.active && (!r.endsAt || r.endsAt > new Date()) && r.quantity > 0,
    endsAt: r.endsAt ? r.endsAt.toISOString().slice(0, 10) : "",
  }));

  // Ofertas que se anuncian en la tienda: promociones automáticas + cupón de Black Friday
  const activeIds = new Set(activePromotions().map((p) => p.id));
  const now = new Date();
  const bf = dbRules.find((r) => r.code === BLACK_FRIDAY_CODE);
  const bfLive = Boolean(bf && bf.active && bf.quantity > 0 && (!bf.startsAt || bf.startsAt <= now) && (!bf.endsAt || bf.endsAt > now));
  const fmt = (d: Date | null | undefined) =>
    d ? d.toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "sin fecha";
  const offers = [
    ...PROMOTIONS.map((p) => ({
      key: p.id,
      name: p.label,
      kind: "Automática (sin código)",
      detail: `${p.pitch}. Solo se descuentan las unidades de esa categoría.`,
      where: p.id === "pack-cars" ? "Portada (slide de Cars), ficha de producto y carrito" : "Carrito",
      live: activeIds.has(p.id),
      how: `Se desactiva con la variable ${p.env}=off.`,
    })),
    ...(bf
      ? [
          {
            key: "black-friday",
            name: bf.name,
            kind: `Cupón · código ${bf.code}`,
            detail: `${Number(bf.reductionPercent)} % en toda la tienda${Number(bf.minimumAmount) > 0 ? `, pedido mínimo ${Number(bf.minimumAmount).toFixed(2)} €` : ""}, ${bf.quantityPerUser} uso(s) por cliente. ${bf._count.uses} uso(s) hasta ahora. Del ${fmt(bf.startsAt)} al ${fmt(bf.endsAt)}.`,
            where: "Portada (slide de Black Friday) y al pagar con el código",
            live: bfLive,
            how: "El slide de la portada desaparece solo si pausas el cupón abajo o cuando caduca.",
          },
        ]
      : []),
  ];

  let categories: Array<{ id: number; name: string }> = [];
  try {
    categories = await prisma.category.findMany({
      where: { levelDepth: { gte: 2 } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
  } catch {
    categories = [];
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            🏷️ Gestión de Precios, Reglas de Descuento y Cupones
          </h2>
          <p className="text-xs text-slate-500">
            Modificación masiva de tarifas, reglas de catálogo (<code>specific_price_rule</code>) y
            cupones promocionales (<code>cart_rule</code>)
          </p>
        </div>
      </div>

      <section className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">📣 Ofertas anunciadas en la tienda</h3>
          <p className="text-xs text-slate-500">Lo que ven los clientes en la portada y en el carrito, y cómo se aplica.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {offers.map((o) => (
            <div key={o.key} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{o.name}</strong>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${o.live ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                  {o.live ? "● Activa" : "Pausada / fuera de fechas"}
                </span>
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">{o.kind}</div>
              <p className="text-xs text-slate-700">{o.detail}</p>
              <p className="text-xs text-slate-500"><b>Dónde se ve:</b> {o.where}</p>
              <p className="text-[11px] text-slate-400">{o.how}</p>
            </div>
          ))}
          {offers.length === 0 && <p className="text-sm text-slate-500">No hay ofertas anunciadas.</p>}
        </div>
      </section>

      <AdminDiscountsClient
        csrfToken={csrfToken}
        catalogRules={catalogRules}
        cartRules={cartRules}
        categories={categories}
      />
    </div>
  );
}

