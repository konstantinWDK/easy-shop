"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

const COOKIE_NAME = "easyshop_cookie_consent";

interface CookiePreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  decidedAt: string;
}

function readConsentCookie(): CookiePreferences | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split(";").map((c) => c.trim());
  for (const part of parts) {
    if (part.startsWith(`${COOKIE_NAME}=`)) {
      const raw = decodeURIComponent(part.slice(COOKIE_NAME.length + 1));
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            necessary: true,
            analytics: Boolean(parsed.analytics),
            marketing: Boolean(parsed.marketing),
            decidedAt: String(parsed.decidedAt || ""),
          };
        }
      } catch {
        if (raw === "all") {
          return { necessary: true, analytics: true, marketing: true, decidedAt: "" };
        }
        if (raw === "essential") {
          return { necessary: true, analytics: false, marketing: false, decidedAt: "" };
        }
      }
    }
  }
  return null;
}

function writeConsentCookie(prefs: CookiePreferences) {
  if (typeof document === "undefined") return;
  const serialized = encodeURIComponent(JSON.stringify(prefs));
  document.cookie = `${COOKIE_NAME}=${serialized}; path=/; max-age=31536000; SameSite=Lax`;
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const existing = readConsentCookie();
    if (!existing) {
      setVisible(true);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }

    const handleOpenSettings = () => {
      const current = readConsentCookie();
      if (current) {
        setAnalytics(current.analytics);
        setMarketing(current.marketing);
      }
      setVisible(true);
      setShowConfig(true);
    };

    window.addEventListener("easyshop:open-cookies", handleOpenSettings);
    return () => {
      window.removeEventListener("easyshop:open-cookies", handleOpenSettings);
    };
  }, []);

  const handleAcceptAll = () => {
    writeConsentCookie({
      necessary: true,
      analytics: true,
      marketing: true,
      decidedAt: new Date().toISOString(),
    });
    setVisible(false);
    setShowConfig(false);
  };

  const handleAcceptEssential = () => {
    writeConsentCookie({
      necessary: true,
      analytics: false,
      marketing: false,
      decidedAt: new Date().toISOString(),
    });
    setVisible(false);
    setShowConfig(false);
  };

  const handleSaveCustom = () => {
    writeConsentCookie({
      necessary: true,
      analytics,
      marketing,
      decidedAt: new Date().toISOString(),
    });
    setVisible(false);
    setShowConfig(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 p-3 sm:p-4 pointer-events-none">
      <div className="max-w-5xl mx-auto bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-purple-500/40 shadow-2xl p-5 sm:p-6 pointer-events-auto">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2">
              <span className="inline-block bg-purple-600 text-white text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                Privacidad y Cookies (LOPD / RGPD)
              </span>
              <span className="text-xs text-slate-300 font-semibold">example.com</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Esta tienda utiliza cookies propias y de terceros para mejorar tu experiencia de
              navegación, recordar los artículos de tu carrito y ofrecer pagos seguros. Si sigues
              navegando o pulsas en «Aceptar todas», entendemos que aceptas dichas políticas junto a
              nuestra{" "}
              <Link
                href="/info/lopd-y-cookies"
                className="text-amber-400 font-bold underline hover:text-amber-300"
              >
                LOPD y Política de Privacidad
              </Link>{" "}
              y nuestra{" "}
              <Link
                href="/info/politica-de-cookies"
                className="text-amber-400 font-bold underline hover:text-amber-300"
              >
                Política de Cookies
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowConfig((prev) => !prev)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-600 hover:border-slate-400 text-xs font-bold text-slate-200 hover:text-white transition"
            >
              {showConfig ? "Ocultar ajustes" : "Configurar"}
            </button>
            <button
              type="button"
              onClick={handleAcceptEssential}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white transition"
            >
              Solo necesarias
            </button>
            <button
              type="button"
              onClick={handleAcceptAll}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-brand-600 hover:from-purple-500 hover:to-brand-500 text-xs font-extrabold text-white shadow-lg transition"
            >
              <span>Aceptar todas</span>
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showConfig && (
          <div className="mt-5 pt-5 border-t border-slate-700/80 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">1. Cookies Técnicas</span>
                  <span className="text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full">
                    Siempre activas
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Imprescindibles para la cesta de compra, seguridad CSRF y pasarela de pago PayPal.
                </p>
              </div>

              <label className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 space-y-1 cursor-pointer block">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">2. Preferencias y Analítica</span>
                  <input
                    type="checkbox"
                    checked={analytics}
                    onChange={(e) => setAnalytics(e.target.checked)}
                    className="h-4 w-4 rounded accent-purple-500"
                  />
                </div>
                <p className="text-[11px] text-slate-300">
                  Permiten recordar tus filtros de personajes y mejorar el catálogo de Easy Shop.
                </p>
              </label>

              <label className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 space-y-1 cursor-pointer block">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">3. Redes Sociales y Ofertas</span>
                  <input
                    type="checkbox"
                    checked={marketing}
                    onChange={(e) => setMarketing(e.target.checked)}
                    className="h-4 w-4 rounded accent-purple-500"
                  />
                </div>
                <p className="text-[11px] text-slate-300">
                  Permiten integrar widgets de redes sociales y mostrar promociones personalizadas.
                </p>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveCustom}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition"
              >
                Guardar mi configuración
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

