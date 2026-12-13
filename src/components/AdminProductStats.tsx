import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { adminUrl } from "@/lib/urls";
import { Trophy, Package, TrendingUp, AlertTriangle, BarChart3 } from "lucide-react";

interface ProductStatRow {
  product_id: number | null;
  product_name: string;
  sku: string | null;
  units: bigint;
  orders_count: bigint;
  revenue: number;
  current_stock: number | null;
}

/** Estadísticas de productos y ventas por producto para el panel de administración. */
export async function AdminProductStats({ months }: { months: number }) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (months - 1));

  let topByUnits: ProductStatRow[] = [];
  let topByRevenue: ProductStatRow[] = [];
  let summary = {
    totalUnits: 0,
    distinctProducts: 0,
    activeProducts: 0,
    outOfStockActive: 0,
  };

  try {
    const [unitsRows, revenueRows, aggRows, activeCount, outOfStockCount] = await Promise.all([
      prisma.$queryRaw<ProductStatRow[]>`
        SELECT
          oi."productId" AS product_id,
          COALESCE(MAX(p.name), MAX(oi."productName")) AS product_name,
          COALESCE(MAX(p.sku), MAX(oi."productReference")) AS sku,
          SUM(oi.quantity)::bigint AS units,
          COUNT(DISTINCT oi."orderId")::bigint AS orders_count,
          COALESCE(SUM(oi."totalPriceTaxIncl"), 0)::float AS revenue,
          MAX(p.stock) AS current_stock
        FROM "OrderItem" oi
        INNER JOIN "Order" o ON o.id = oi."orderId"
        LEFT JOIN "Product" p ON p.id = oi."productId"
        WHERE o."createdAt" >= ${start}
          AND o."testMode" = false
          AND o.valid = true
        GROUP BY COALESCE(oi."productId"::text, oi."productName"), oi."productId"
        ORDER BY units DESC, revenue DESC
        LIMIT 10
      `,
      prisma.$queryRaw<ProductStatRow[]>`
        SELECT
          oi."productId" AS product_id,
          COALESCE(MAX(p.name), MAX(oi."productName")) AS product_name,
          COALESCE(MAX(p.sku), MAX(oi."productReference")) AS sku,
          SUM(oi.quantity)::bigint AS units,
          COUNT(DISTINCT oi."orderId")::bigint AS orders_count,
          COALESCE(SUM(oi."totalPriceTaxIncl"), 0)::float AS revenue,
          MAX(p.stock) AS current_stock
        FROM "OrderItem" oi
        INNER JOIN "Order" o ON o.id = oi."orderId"
        LEFT JOIN "Product" p ON p.id = oi."productId"
        WHERE o."createdAt" >= ${start}
          AND o."testMode" = false
          AND o.valid = true
        GROUP BY COALESCE(oi."productId"::text, oi."productName"), oi."productId"
        ORDER BY revenue DESC, units DESC
        LIMIT 10
      `,
      prisma.$queryRaw<Array<{ total_units: bigint | null; distinct_products: bigint }>>`
        SELECT
          COALESCE(SUM(oi.quantity), 0)::bigint AS total_units,
          COUNT(DISTINCT COALESCE(oi."productId"::text, oi."productName"))::bigint AS distinct_products
        FROM "OrderItem" oi
        INNER JOIN "Order" o ON o.id = oi."orderId"
        WHERE o."createdAt" >= ${start}
          AND o."testMode" = false
          AND o.valid = true
      `,
      prisma.product.count({ where: { active: true } }),
      prisma.product.count({ where: { active: true, stock: { lte: 0 } } }),
    ]);

    topByUnits = unitsRows;
    topByRevenue = revenueRows;
    summary = {
      totalUnits: Number(aggRows[0]?.total_units || 0),
      distinctProducts: Number(aggRows[0]?.distinct_products || 0),
      activeProducts: activeCount,
      outOfStockActive: outOfStockCount,
    };
  } catch {
    // DB not initialized yet
  }

  const bestSeller = topByUnits[0];
  const maxUnits = Math.max(1, ...topByUnits.map((r) => Number(r.units)));
  const maxRevenue = Math.max(1, ...topByRevenue.map((r) => Number(r.revenue)));
  const eur = (n: number) =>
    `${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-slate-900">
          <BarChart3 className="w-5 h-5 text-brand-600" />
          <span>Estadísticas de Productos y Ventas (últimos {months} meses)</span>
        </h2>
        <Link
          href={adminUrl("/products")}
          className="text-xs font-bold text-brand-600 hover:underline"
        >
          Gestionar catálogo →
        </Link>
      </div>

      {/* KPIs de productos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Producto Más Vendido</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          {bestSeller ? (
            <>
              <p className="text-sm font-black text-slate-900 line-clamp-2 pt-1">
                {bestSeller.product_id ? (
                  <Link
                    href={adminUrl(`/products/${bestSeller.product_id}`)}
                    className="hover:text-brand-600 transition"
                  >
                    {bestSeller.product_name}
                  </Link>
                ) : (
                  bestSeller.product_name
                )}
              </p>
              <p className="text-xs font-bold text-emerald-700">
                {Number(bestSeller.units)} uds · {eur(Number(bestSeller.revenue))}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400 pt-1">Sin ventas en el periodo</p>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Unidades Vendidas</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 pt-1">
            {summary.totalUnits.toLocaleString("es-ES")}
          </p>
          <p className="text-xs text-slate-500">
            En pedidos válidos ({months} meses)
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Productos Vendidos</span>
            <Package className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 pt-1">
            {summary.distinctProducts.toLocaleString("es-ES")}
          </p>
          <p className="text-xs text-slate-500">
            De {summary.activeProducts.toLocaleString("es-ES")} activos en catálogo
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Activos Sin Stock</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 pt-1">
            {summary.outOfStockActive.toLocaleString("es-ES")}
          </p>
          <p className="text-xs text-slate-500">
            Productos activos con stock ≤ 0
          </p>
        </div>
      </div>

      {/* Rankings Top 10 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top 10 por Unidades */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Top 10 Productos Más Vendidos (Unidades)
              </h3>
              <p className="text-xs text-slate-500">
                Últimos {months} meses · Pedidos válidos
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {topByUnits.map((row, idx) => {
              const units = Number(row.units);
              const pct = Math.round((units / maxUnits) * 100);
              return (
                <div key={`${row.product_id ?? row.product_name}-${idx}`} className="p-4 space-y-1.5 hover:bg-slate-50/70">
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-black shrink-0 ${
                            idx === 0
                              ? "bg-amber-100 text-amber-800"
                              : idx < 3
                                ? "bg-purple-100 text-purple-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        {row.product_id ? (
                          <Link
                            href={adminUrl(`/products/${row.product_id}`)}
                            className="font-bold text-slate-900 hover:text-brand-600 truncate"
                            title={row.product_name}
                          >
                            {row.product_name}
                          </Link>
                        ) : (
                          <span className="font-bold text-slate-900 truncate" title={row.product_name}>
                            {row.product_name}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5 pl-7 text-[11px] text-slate-500">
                        {row.sku && <span>Ref: {row.sku}</span>}
                        <span>· {Number(row.orders_count)} pedidos</span>
                        {row.current_stock !== null && (
                          <span
                            className={`font-semibold ${
                              row.current_stock <= 0 ? "text-red-600" : "text-slate-500"
                            }`}
                          >
                            · Stock: {row.current_stock}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-slate-900">{units} uds</p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {eur(Number(row.revenue))}
                      </p>
                    </div>
                  </div>
                  <div className="pl-7">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            {topByUnits.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-400">
                No hay ventas registradas en los últimos {months} meses.
              </p>
            )}
          </div>
        </div>

        {/* Top 10 por Facturación */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Top 10 Productos por Facturación
              </h3>
              <p className="text-xs text-slate-500">
                Ingresos totales (IVA incl.) · Últimos {months} meses
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {topByRevenue.map((row, idx) => {
              const rev = Number(row.revenue);
              const pct = Math.round((rev / maxRevenue) * 100);
              return (
                <div key={`${row.product_id ?? row.product_name}-rev-${idx}`} className="p-4 space-y-1.5 hover:bg-slate-50/70">
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-black shrink-0 ${
                            idx === 0
                              ? "bg-emerald-100 text-emerald-800"
                              : idx < 3
                                ? "bg-sky-100 text-sky-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        {row.product_id ? (
                          <Link
                            href={adminUrl(`/products/${row.product_id}`)}
                            className="font-bold text-slate-900 hover:text-brand-600 truncate"
                            title={row.product_name}
                          >
                            {row.product_name}
                          </Link>
                        ) : (
                          <span className="font-bold text-slate-900 truncate" title={row.product_name}>
                            {row.product_name}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5 pl-7 text-[11px] text-slate-500">
                        {row.sku && <span>Ref: {row.sku}</span>}
                        <span>· {Number(row.units)} uds</span>
                        <span>· {Number(row.orders_count)} pedidos</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-emerald-700">{eur(rev)}</p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {Number(row.units)} uds
                      </p>
                    </div>
                  </div>
                  <div className="pl-7">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            {topByRevenue.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-400">
                No hay ventas registradas en los últimos {months} meses.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
