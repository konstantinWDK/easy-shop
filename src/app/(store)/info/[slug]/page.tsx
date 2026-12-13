import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { LEGAL_PAGES, STORE_LEGAL_INFO } from "@/lib/legal-pages";

export const dynamic = "force-dynamic";

interface InfoPageProps {
  params: {
    slug: string;
  };
}

function resolveLegalPage(slug: string) {
  const normalized = (slug || "").toLowerCase().trim();
  if (LEGAL_PAGES[normalized]) return LEGAL_PAGES[normalized];
  if (normalized === "legal-notice") return LEGAL_PAGES["aviso-legal"];
  if (normalized === "contactenos" || normalized === "contact-us") return LEGAL_PAGES["contacto"];
  return null;
}

export async function generateMetadata({ params }: InfoPageProps): Promise<Metadata> {
  const page = resolveLegalPage(params.slug);
  if (!page) {
    return { title: "Información Legal | Easy Shop" };
  }
  return {
    title: `${page.title} | Easy Shop`,
    description: page.subtitle,
    alternates: {
      canonical: `/info/${page.slug}`,
    },
  };
}

export default async function StoreInfoPage({ params }: InfoPageProps) {
  const page = resolveLegalPage(params.slug);
  if (!page) {
    notFound();
  }

  const csrfToken = getOrCreateCsrfToken();
  let categories: Array<{ id: number; name: string; slug: string; imageUrl: string | null }> = [];
  try {
    categories = await prisma.category.findMany({
      where: { active: true, levelDepth: { gte: 2 } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      take: 18,
      select: { id: true, name: true, slug: true, imageUrl: true },
    });
  } catch {
    categories = [];
  }

  const navItems = Object.values(LEGAL_PAGES);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <StoreHeader categories={categories} csrfToken={csrfToken} />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Breadcrumb */}
        <nav className="text-xs text-slate-500 flex items-center gap-2">
          <Link href="/" className="hover:text-brand-600 font-semibold">
            Inicio
          </Link>
          <span>/</span>
          <span className="text-slate-400">Información Legal</span>
          <span>/</span>
          <span className="text-slate-900 font-bold">{page.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
          {/* Sidebar Navigation */}
          <aside className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 lg:sticky lg:top-24">
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Páginas Legales y Ayuda
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Documentación de Tiendas MAX
              </p>
            </div>

            <ul className="space-y-1.5">
              {navItems.map((item) => {
                const isActive = item.slug === page.slug;
                return (
                  <li key={item.slug}>
                    <Link
                      href={`/info/${item.slug}`}
                      className={`block px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                        isActive
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {item.title}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
              <p className="font-bold text-slate-900">Atención al Cliente Online</p>
              <p>{STORE_LEGAL_INFO.email}</p>
              <p className="text-[11px] text-slate-400">
                Responsable: {STORE_LEGAL_INFO.ownerName}
              </p>
            </div>
          </aside>

          {/* Main Legal Content */}
          <article className="lg:col-span-3 bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-8">
            <header className="border-b border-slate-200 pb-6 space-y-2">
              {page.updatedAt && (
                <p className="text-xs text-slate-400">{page.updatedAt}</p>
              )}
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900">{page.title}</h1>
              <p className="text-sm text-slate-600">{page.subtitle}</p>
            </header>

            <div className="space-y-8">
              {page.sections.map((section, idx) => (
                <section key={idx} className="space-y-3">
                  {section.heading && (
                    <h2 className="text-lg font-extrabold text-slate-900 border-l-4 border-brand-500 pl-3">
                      {section.heading}
                    </h2>
                  )}
                  <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                    {section.paragraphs.map((p, pIdx) => (
                      <p key={pIdx}>{p}</p>
                    ))}
                  </div>
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc list-inside space-y-2 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-sm text-slate-700">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx} className="leading-relaxed">
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>

      <StoreFooter />
    </div>
  );
}

