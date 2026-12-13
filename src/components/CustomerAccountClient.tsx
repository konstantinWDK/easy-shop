"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function CustomerAuthForms({ csrfToken }: { csrfToken: string }) {
  const router = useRouter();
  const formStartedAtRef = useRef<number>(Date.now());
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regFirstName, setRegFirstName] = useState("");
  const [regLastName, setRegLastName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regWebsite, setRegWebsite] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          email: loginEmail,
          password: loginPassword,
          csrfToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Error al iniciar sesión.");
      } else {
        router.refresh();
      }
    } catch {
      setError("Error de conexión.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          firstName: regFirstName,
          lastName: regLastName,
          email: regEmail,
          password: regPassword,
          csrfToken,
          website: regWebsite,
          formStartedAt: formStartedAtRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Error al crear cuenta.");
      } else {
        router.refresh();
      }
    } catch {
      setError("Error de conexión.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Login */}
        <form
          onSubmit={handleLogin}
          className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4"
        >
          <div>
            <span className="inline-block bg-brand-50 text-brand-700 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
              Clientes Registrados
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-1">Iniciar Sesión en Mi Cuenta</h2>
            <p className="text-xs text-slate-500">
              Consulta tus pedidos históricos, estado de envío, direcciones y facturas.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Correo electrónico</label>
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              placeholder="tu@email.com"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Contraseña</label>
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              placeholder="••••••••"
            />
          </div>

          <div className="flex items-center justify-between">
            <a href="/mi-cuenta/recuperar-contrasena" className="text-xs text-blue-600 hover:underline">
              ¿Olvidaste tu contraseña?
            </a>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-600 hover:bg-brand-500 text-white font-extrabold py-3 rounded-xl text-sm shadow transition"
          >
            {loading ? "Entrando..." : "Entrar a Mi Cuenta →"}
          </button>
        </form>

        {/* Register */}
        <form
          onSubmit={handleRegister}
          className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4"
        >
          <div>
            <span className="inline-block bg-purple-100 text-purple-800 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
              Nuevo Cliente
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-1">Crear Cuenta en Easy Shop</h2>
            <p className="text-xs text-slate-500">
              Regístrate para recibir seguimiento directo de tus pedidos y guardar tus direcciones.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="hidden" aria-hidden="true">
              <label htmlFor="reg-website">Sitio web</label>
              <input
                id="reg-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={regWebsite}
                onChange={(e) => setRegWebsite(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Nombre</label>
              <input
                type="text"
                required
                value={regFirstName}
                onChange={(e) => setRegFirstName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Apellidos</label>
              <input
                type="text"
                required
                value={regLastName}
                onChange={(e) => setRegLastName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Correo electrónico</label>
            <input
              type="email"
              required
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              placeholder="tu@email.com"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Contraseña (mínimo 8 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              placeholder="Mínimo 8 caracteres"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold py-3 rounded-xl text-sm shadow transition"
          >
            Crear Cuenta →
          </button>
        </form>
      </div>
    </div>
  );
}

export function CustomerLogoutButton({ csrfToken }: { csrfToken: string }) {
  const router = useRouter();
  const handleLogout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ csrfToken }),
    });
    router.refresh();
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-red-600 hover:text-white text-slate-700 text-xs font-bold transition"
    >
      Cerrar sesión
    </button>
  );
}

