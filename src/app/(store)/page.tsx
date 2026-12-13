import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { loadStoreConfig } from "@/lib/store-config";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { getCategoryUrl, getProductUrl } from "@/lib/urls";
import { ProductCardGallery } from "@/components/ProductCardGallery";
import { cardPrices } from "@/lib/discounts";
import { PriceTag } from "@/components/PriceTag";
import { ArrowRight, X } from "lucide-react";

export const dynamic = "force-dynamic";

interface StorePageProps {
  searchParams?: {
    q?: string;
    page?: string;
  };
}

export default async function EasyShopHomePage({ searchParams }: StorePageProps) {
  const employeeCount = await prisma.employee.count().catch(() => -1);
  if (employeeCount === 0) {
    redirect("/setup");
  }

  const q = searchParams?.q?.trim() || "";
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const perPage = 24;
  const csrfToken = getOrCreateCsrfToken();

  const [storeConfig, headerCategories] = await Promise.all([
    loadStoreConfig(),
    prisma.category
      .findMany({
        where: { active: true, id: { notIn: [1, 2] } },
        orderBy: [{ levelDepth: "asc" }, { position: "asc" }],
        select: { id: true, legacyId: true, name: true, slug: true, imageUrl: true, levelDepth: true },
      })
      .catch(() => []),
  ]);

  if (q) {
    const where: Prisma.ProductWhereInput = {
      active: true,
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    };
    const [total, results] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: [{ stock: "desc" }, { id: "desc" }],
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 3 },
          defaultCategory: { select: { name: true, slug: true } },
        },
      }),
    ]);
    const priceMap = await cardPrices(
      results.map((p) => ({
        id: p.id,
        price: p.price,
        taxRate: p.taxRate,
        defaultCategoryId: p.defaultCategoryId,
      }))
    );
    const totalPages = Math.max(1, Math.ceil(total / perPage));

    return (
      <div className="min-h-screen flex flex-col bg-white text-slate-900">
        <StoreHeader categories={headerCategories} csrfToken={csrfToken} initialQuery={q} />
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 py-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-2xl font-black text-slate-950">Resultados para &ldquo;{q}&rdquo;</h1>
              <p className="text-sm text-slate-500">{total} productos encontrados</p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800"
            >
              <X className="w-3.5 h-3.5" /> Limpiar búsqueda
            </Link>
          </div>
          {results.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-200">
              <p className="text-base font-bold text-slate-800">No encontramos productos para &ldquo;{q}&rdquo;.</p>
              <Link
                href="/"
                style={{ backgroundColor: storeConfig.accentColor }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-slate-950 text-sm font-black"
              >
                Volver a la tienda
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {results.map((p) => {
                const imgs = p.images.map((im) => im.url);
                const pr = priceMap.get(p.id) || { priceIncl: Number(p.price) * 1.21, regularIncl: null };
                const onSale = pr.regularIncl != null && pr.regularIncl > pr.priceIncl + 0.004;
                const pct = onSale ? Math.round((1 - pr.priceIncl / (pr.regularIncl as number)) * 100) : 0;
                return (
                  <Link
                    key={p.id}
                    href={getProductUrl(p)}
                    className="group bg-white border border-slate-200 hover:border-slate-900 rounded-xl overflow-hidden flex flex-col transition shadow-sm hover:shadow-md"
                  >
                    <div className="relative aspect-square bg-slate-50">
                      <ProductCardGallery
                        images={imgs}
                        alt={p.name}
                        badge={
                          onSale ? (
                            <span
                              style={{ backgroundColor: storeConfig.accentColor }}
                              className="inline-block text-slate-950 text-[11px] font-black px-2 py-0.5 rounded"
                            >
                              -{pct}%
                            </span>
                          ) : p.stock <= 0 ? (
                            <span className="inline-block bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                              Agotado
                            </span>
                          ) : null
                        }
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 group-hover:underline">
                        {p.name}
                      </h3>
                      <PriceTag priceIncl={pr.priceIncl} regularIncl={pr.regularIncl} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  href={`/?q=${encodeURIComponent(q)}&page=${n}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    n === page
                      ? "border-slate-900 text-slate-950"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                  style={n === page ? { backgroundColor: storeConfig.accentColor } : undefined}
                >
                  {n}
                </Link>
              ))}
            </div>
          )}
        </main>
        <StoreFooter />
      </div>
    );
  }

  const featuredProducts = await prisma.product
    .findMany({
      where: { active: true },
      orderBy: [{ stock: "desc" }, { id: "desc" }],
      take: 20,
      include: {
        images: { orderBy: [{ isCover: "desc" }, { position: "asc" }], take: 3 },
        defaultCategory: { select: { name: true, slug: true } },
      },
    })
    .catch(() => []);

  const priceMap = await cardPrices(
    featuredProducts.map((p) => ({
      id: p.id,
      price: p.price,
      taxRate: p.taxRate,
      defaultCategoryId: p.defaultCategoryId,
    }))
  );

  const topCategories = headerCategories.slice(0, 8);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreHeader categories={headerCategories} csrfToken={csrfToken} />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 py-8 space-y-12">
        {/* Hero configurable desde /admin/store */}
        <section
          className="rounded-3xl p-8 sm:p-12 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
          style={{ backgroundColor: storeConfig.primaryColor }}
        >
          <div className="space-y-3 max-w-2xl">
            <span
              className="inline-block px-3 py-1 rounded-full text-xs font-black text-slate-950"
              style={{ backgroundColor: storeConfig.accentColor }}
            >
              {storeConfig.announcementText}
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              {storeConfig.storeName}
            </h1>
            <p className="text-sm sm:text-base text-slate-200">{storeConfig.tagline}</p>
          </div>
          {topCategories[0] && (
            <Link
              href={getCategoryUrl(topCategories[0])}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-black text-slate-950 transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: storeConfig.accentColor }}
            >
              <span>Explorar catálogo</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </section>

        {/* Categorías destacadas */}
        {topCategories.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-black text-slate-950">Categorías</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {topCategories.map((cat) => (
                <Link
                  key={cat.id}
                  href={getCategoryUrl(cat)}
                  className="group border border-slate-200 hover:border-slate-900 rounded-2xl p-4 bg-slate-50 hover:bg-white transition flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-bold text-slate-900 truncate">{cat.name}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Catálogo destacado */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h2 className="text-xl font-black text-slate-950">Productos destacados</h2>
          </div>
          {featuredProducts.length === 0 ? (
            <div className="py-16 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <p className="text-base font-bold text-slate-800">Tu tienda Easy Shop está lista.</p>
              <p className="text-xs text-slate-500">
                Añade tus primeros productos y categorías desde el panel de administración.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {featuredProducts.map((p) => {
                const imgs = p.images.map((im) => im.url);
                const pr = priceMap.get(p.id) || { priceIncl: Number(p.price) * 1.21, regularIncl: null };
                const onSale = pr.regularIncl != null && pr.regularIncl > pr.priceIncl + 0.004;
                const pct = onSale ? Math.round((1 - pr.priceIncl / (pr.regularIncl as number)) * 100) : 0;
                return (
                  <Link
                    key={p.id}
                    href={getProductUrl(p)}
                    className="group bg-white border border-slate-200 hover:border-slate-900 rounded-xl overflow-hidden flex flex-col transition shadow-sm hover:shadow-md"
                  >
                    <div className="relative aspect-square bg-slate-50">
                      <ProductCardGallery
                        images={imgs}
                        alt={p.name}
                        badge={
                          onSale ? (
                            <span
                              style={{ backgroundColor: storeConfig.accentColor }}
                              className="inline-block text-slate-950 text-[11px] font-black px-2 py-0.5 rounded"
                            >
                              -{pct}%
                            </span>
                          ) : p.stock <= 0 ? (
                            <span className="inline-block bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                              Agotado
                            </span>
                          ) : null
                        }
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 group-hover:underline">
                        {p.name}
                      </h3>
                      <PriceTag priceIncl={pr.priceIncl} regularIncl={pr.regularIncl} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <StoreFooter />
    </div>
  );
}
