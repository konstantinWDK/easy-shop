"use client";

import React, { useState } from "react";
import Link from "next/link";

interface SetupWizardProps {
  adminPath: string;
  defaultStoreName: string;
  defaultEmail: string;
}

export function SetupWizardClient({
  adminPath,
  defaultStoreName,
  defaultEmail,
}: SetupWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [storeName, setStoreName] = useState(defaultStoreName || "Easy Shop");
  const [tagline, setTagline] = useState("Tu tienda online");
  const [contactEmail, setContactEmail] = useState(defaultEmail || "");
  const [primaryColor, setPrimaryColor] = useState("#111827");
  const [accentColor, setAccentColor] = useState("#f59e0b");

  const [adminFirstName, setAdminFirstName] = useState("");
  const [adminLastName, setAdminLastName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPassword2, setAdminPassword2] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [installedEmail, setInstalledEmail] = useState("");

  function handleNextStep(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (storeName.trim().length < 2) {
      setError("Introduce un nombre de tienda válido.");
      return;
    }
    if (!contactEmail.includes("@")) {
      setError("Introduce un email de contacto válido.");
      return;
    }
    if (!adminEmail) setAdminEmail(contactEmail.trim());
    setStep(2);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (adminPassword.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (adminPassword !== adminPassword2) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: storeName.trim(),
          tagline: tagline.trim() || "Tu tienda online",
          contactEmail: contactEmail.trim(),
          primaryColor,
          accentColor,
          adminFirstName: adminFirstName.trim(),
          adminLastName: adminLastName.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "No se pudo completar la instalación.");
        return;
      }
      setInstalledEmail(data.adminEmail || adminEmail.trim());
      setStep(3);
    } catch {
      setError("Error de red al completar la instalación.");
    } finally {
      setLoading(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fullAdminUrl = `${origin}${adminPath}`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-block text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
              Easy Shop · Asistente de Instalación
            </span>
            <h1 className="text-2xl font-black text-white mt-1">
              {step === 1 && "1. Configura tu tienda"}
              {step === 2 && "2. Cuenta de Administrador"}
              {step === 3 && "¡Instalación completada!"}
            </h1>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 w-7 rounded-full transition ${
                  step >= n ? "bg-amber-400" : "bg-slate-700"
                }`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs font-semibold px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleNextStep} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Nombre de la tienda
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Mi Tienda Online"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Subtítulo / Eslogan
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Tu tienda online"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Email de contacto
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="info@tutienda.com"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Color principal
                </label>
                <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-300">{primaryColor}</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Color de acento
                </label>
                <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-300">{accentColor}</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm py-3 rounded-xl transition"
            >
              Continuar →
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Nombre
                </label>
                <input
                  type="text"
                  required
                  value={adminFirstName}
                  onChange={(e) => setAdminFirstName(e.target.value)}
                  placeholder="Admin"
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Apellidos
                </label>
                <input
                  type="text"
                  required
                  value={adminLastName}
                  onChange={(e) => setAdminLastName(e.target.value)}
                  placeholder="Tienda"
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Email de acceso al admin
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@tutienda.com"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Contraseña (mín. 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Repite la contraseña
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={adminPassword2}
                onChange={(e) => setAdminPassword2(e.target.value)}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-3 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800"
              >
                ← Atrás
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-sm py-3 rounded-xl transition"
              >
                {loading ? "Instalando..." : "Finalizar instalación"}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="bg-emerald-950/50 border border-emerald-700/50 rounded-2xl p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                Tu enlace al Panel de Administración
              </p>
              <p className="text-sm font-mono font-bold text-white break-all select-all">
                {fullAdminUrl}
              </p>
              <p className="text-xs text-slate-300 pt-1">
                Usuario creado: <span className="font-bold text-white">{installedEmail}</span>
              </p>
            </div>

            <p className="text-xs text-slate-400">
              Guarda este enlace en favoritos. Este asistente de instalación queda bloqueado
              automáticamente por seguridad.
            </p>

            <div className="flex gap-3">
              <Link
                href="/"
                className="px-4 py-3 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800"
              >
                Ver tienda
              </Link>
              <Link
                href={adminPath}
                className="flex-1 text-center bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm py-3 rounded-xl transition"
              >
                Ir al Panel Admin →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
