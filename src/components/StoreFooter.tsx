"use client";

import React from "react";
import Link from "next/link";
import { STORE_LEGAL_INFO } from "@/lib/legal-pages";
import { CookieBanner } from "@/components/CookieBanner";
import {
  Lock,
  Truck,
  ShieldCheck,
  MessageCircle,
  Settings,
  User,
  Package,
  MapPin,
  Map as MapIcon,
} from "lucide-react";

export function StoreFooter() {
  const openCookiePreferences = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("easyshop:open-cookies"));
    }
  };

  return (
    <>
      <footer className="mt-16 bg-slate-900 text-slate-300 border-t border-slate-800">
        {/* Top Reassurance Bar (migrated from TC_html_box_1 in example.com) */}
        <div className="bg-slate-800/80 border-b border-slate-700/70">
          <div className="max-w-[1440px] mx-auto px-4 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-white">Tus pagos están protegidos</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Paga con seguridad. Tus pagos están respaldados por SSL y PayPal.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-white">¡Envío Gratis con Seguimiento!</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Todos tus pedidos incluyen envío y código de seguimiento en tu correo.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-white">Garantía de Reembolso</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Si tu pedido no llega dentro del tiempo de seguridad establecido te devolvemos el dinero.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-white">Soporte Online</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Atención directa por email · {STORE_LEGAL_INFO.email}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Main 4-Column Footer */}
        <div className="max-w-[1440px] mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Columna 1: Sobre la tienda y Contacto */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              <img
                src="/legacy-media/logo/my-shop-logo-1589026578.jpg"
                alt="Easy Shop"
                className="h-12 w-auto object-contain bg-white px-3 py-1.5 rounded-xl"
              />
            </Link>
            <p className="text-xs text-slate-400 leading-relaxed">
              Tienda 100% online especializada en gorras planas, trucker, béisbol, vintage y complementos urbanos al mejor precio.
            </p>
            <div className="space-y-1.5 text-xs text-slate-300 pt-1">
              <p>
                <span className="text-slate-400 font-semibold">Contacto Online:</span>{" "}
                <a
                  href={`mailto:${STORE_LEGAL_INFO.email}`}
                  className="text-amber-400 hover:underline font-semibold"
                >
                  {STORE_LEGAL_INFO.email}
                </a>
              </p>
              <p className="text-[11px] text-slate-400">
                Tienda exclusivamente online · Envío con seguimiento en todos tus pedidos
              </p>
            </div>
          </div>

          {/* Columna 2: Información Legal (mlic_iqit_link_block #1 & mlic_cms) */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold uppercase tracking-wider text-white">
              Información y Legal
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/info/envios" className="hover:text-amber-400 transition">
                  Envíos y Devoluciones
                </Link>
              </li>
              <li>
                <Link href="/info/aviso-legal" className="hover:text-amber-400 transition">
                  Aviso Legal
                </Link>
              </li>
              <li>
                <Link href="/info/pago-seguro" className="hover:text-amber-400 transition">
                  Pago Seguro (SSL / PayPal)
                </Link>
              </li>
              <li>
                <Link href="/info/lopd-y-cookies" className="hover:text-amber-400 transition">
                  LOPD y Política de Privacidad
                </Link>
              </li>
              <li>
                <Link href="/info/politica-de-cookies" className="hover:text-amber-400 transition">
                  Política de Cookies
                </Link>
              </li>
              <li>
                <Link href="/info/tienda" className="hover:text-amber-400 transition">
                  Sobre La Tienda
                </Link>
              </li>
              <li>
                <Link href="/contacto" className="hover:text-amber-400 transition">
                  Contacto y Preguntas Frecuentes (FAQ)
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  className="inline-flex items-center gap-1.5 text-amber-400 hover:text-amber-300 font-semibold underline"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configurar Cookies</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Columna 3: Categorías Populares */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold uppercase tracking-wider text-white">
              Categorías Top
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  href="/categoria/figuras-de-accion"
                  className="hover:text-amber-400 transition"
                >
                  Figuras de Acción Coleccionables
                </Link>
              </li>
              <li>
                <Link
                  href="/categoria/figuras-de-marvel"
                  className="hover:text-amber-400 transition"
                >
                  Figuras de Marvel y Vengadores
                </Link>
              </li>
              <li>
                <Link
                  href="/categoria/figuras-de-dragon-ball"
                  className="hover:text-amber-400 transition"
                >
                  Figuras Dragon Ball
                </Link>
              </li>
              <li>
                <Link href="/categoria/naruto-figuras" className="hover:text-amber-400 transition">
                  Figuras y Lámparas de Naruto
                </Link>
              </li>
              <li>
                <Link
                  href="/categoria/one-piece-figuras"
                  className="hover:text-amber-400 transition"
                >
                  One Piece Figuras
                </Link>
              </li>
              <li>
                <Link href="/categoria/demon-slayer" className="hover:text-amber-400 transition">
                  Demon Slayer Kimetsu no Yaiba
                </Link>
              </li>
              <li>
                <Link
                  href="/categoria/juguetes-antiestres"
                  className="hover:text-amber-400 transition"
                >
                  Juguetes Antiestrés y Fidget
                </Link>
              </li>
              <li>
                <Link href="/categoria/peluches-online" className="hover:text-amber-400 transition">
                  Peluches Reversibles y Kawaii
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 4: Usuario y Pago Seguro */}
          <div className="space-y-4">
            <h4 className="text-sm font-extrabold uppercase tracking-wider text-white">
              Área de Usuario
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/mi-cuenta" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition">
                  <User className="w-3.5 h-3.5" />
                  <span>Mi Cuenta / Iniciar Sesión</span>
                </Link>
              </li>
              <li>
                <Link href="/mi-cuenta" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition">
                  <Package className="w-3.5 h-3.5" />
                  <span>Mis Pedidos y Seguimiento</span>
                </Link>
              </li>
              <li>
                <Link href="/mi-cuenta" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Mis Direcciones de Envío</span>
                </Link>
              </li>
              <li>
                <Link href="/info/pago-seguro" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Información de Pago Seguro</span>
                </Link>
              </li>
              <li>
                <Link href="/sitemap.xml" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition">
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Mapa del Sitio (Sitemap XML)</span>
                </Link>
              </li>
            </ul>

            <div className="pt-2 space-y-2">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Métodos de Pago 100% Seguros
              </span>
              <div className="flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-sky-400">
                  PayPal
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-white">
                  VISA
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-amber-400">
                  Mastercard
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-emerald-400">
                  SSL 256-Bit
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-slate-800 bg-slate-950/60 py-5 px-4 text-xs text-slate-400">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <p>
              © {new Date().getFullYear()} <strong>{STORE_LEGAL_INFO.shopName}</strong> — Todos los
              derechos reservados.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/info/aviso-legal" className="hover:text-white">
                Aviso Legal
              </Link>
              <Link href="/info/lopd-y-cookies" className="hover:text-white">
                Privacidad (LOPD)
              </Link>
              <Link href="/info/politica-de-cookies" className="hover:text-white">
                Cookies
              </Link>
              <Link href="/info/envios" className="hover:text-white">
                Envíos
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <CookieBanner />
    </>
  );
}

