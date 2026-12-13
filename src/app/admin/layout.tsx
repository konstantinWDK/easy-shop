import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOrCreateCsrfToken, requireAdminSession } from "@/lib/auth-server";
import { AdminLoginGate, AdminLogoutButton } from "@/components/AdminLoginGate";
import { adminUrl } from "@/lib/urls";
import { prisma } from "@/lib/prisma";
import { unansweredWhere } from "@/lib/support";
import { paymentModes } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = requireAdminSession();
  const csrfToken = getOrCreateCsrfToken();

  if (!session) {
    const employeeCount = await prisma.employee.count().catch(() => 1);
    if (employeeCount === 0) {
      redirect("/setup");
    }
    return <AdminLoginGate csrfToken={csrfToken} />;
  }

  const pendingSupport = await prisma.customerThread
    .count({ where: unansweredWhere() })
    .catch(() => 0);

  const navSections: Array<{ title: string; items: Array<{ href: string; label: string; badge?: number }> }> = [
    { title: "", items: [{ href: adminUrl(""), label: "📊 Panel" }] },
    {
      title: "Ventas",
      items: [
        { href: adminUrl("/orders"), label: "📦 Pedidos" },
        { href: adminUrl("/customers"), label: "👥 Clientes" },
        { href: adminUrl("/invoices"), label: "🧾 Facturas" },
      ],
    },
    {
      title: "Clientes",
      items: [
        { href: adminUrl("/crm"), label: "💬 Atención", badge: pendingSupport },
        { href: adminUrl("/emails"), label: "✉️ Emails enviados" },
        { href: adminUrl("/order-states"), label: "🔖 Estados y plantillas" },
      ],
    },
    {
      title: "Catálogo",
      items: [
        { href: adminUrl("/products"), label: "🧸 Productos" },
        { href: adminUrl("/categories"), label: "📂 Categorías" },
        { href: adminUrl("/prices"), label: "💶 Precios" },
        { href: adminUrl("/discounts"), label: "🏷️ Descuentos" },
      ],
    },
    {
      title: "Proveedor",
      items: [
        { href: adminUrl("/aliexpress"), label: "📦 AliExpress" },
      ],
    },
    {
      title: "Ajustes",
      items: [
        { href: adminUrl("/store"), label: "🎨 Apariencia y Tienda" },
        { href: adminUrl("/updates"), label: "🚀 Actualizaciones" },
        { href: adminUrl("/paypal"), label: "💳 Pasarela PayPal" },
        { href: adminUrl("/crm/smtp"), label: "⚙️ Correo" },
        { href: adminUrl("/aliexpress/settings"), label: "🔗 AliExpress API" },
        { href: adminUrl("/employees"), label: "👔 Equipo" },
        { href: adminUrl("/seo"), label: "🔍 SEO" },
      ],
    },
  ];


  return (
    <div className="min-h-screen flex bg-slate-100">
      <aside className="no-print w-52 bg-slate-900 text-slate-200 flex flex-col justify-between shrink-0">
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black flex items-center justify-center text-sm shrink-0">
              ES
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-white text-sm truncate">Easy Shop</p>
              <p className="text-[11px] text-emerald-400 font-semibold truncate">
                🔒 {session.role}
              </p>
            </div>
          </div>

          <nav className="space-y-4">
            {navSections.map((sec) => (
              <div key={sec.title || "home"} className="space-y-0.5">
                {sec.title && <p className="px-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{sec.title}</p>}
                {sec.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between px-3.5 py-2 rounded-xl text-[13px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition"
                  >
                    {item.label}
                    {item.badge ? (
                      <span className="bg-red-600 text-white rounded-full px-1.5 text-[10px] font-black">{item.badge}</span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <Link
            href="/"
            className="block w-full text-center bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold py-2.5 rounded-xl transition"
          >
            🏪 Ver Tienda Pública →
          </Link>
          <AdminLogoutButton csrfToken={csrfToken} />
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              Centro de Gestión E-Commerce — Easy Shop
            </h1>
            <p className="text-xs text-slate-500">
              Ruta segura activa ({adminUrl("")}) · Sesión autenticada ({session.role})
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {paymentModes()
              .filter((m) => m.configured)
              .map((m) => (
                <Link
                  key={m.provider}
                  href={m.provider === "paypal" ? adminUrl("/paypal") : "#"}
                  title={m.testMode ? "Modo pruebas: no se cobra dinero real · Click para ver panel" : "Cobros reales · Click para ver panel PayPal"}
                  className={`px-3 py-1 rounded-full font-bold transition hover:opacity-80 shadow-sm ${
                    m.testMode ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  💳 {m.label} →
                </Link>
              ))}
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
