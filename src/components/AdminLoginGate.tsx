"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginGate({ csrfToken }: { csrfToken: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Credenciales inválidas.");
      } else {
        router.refresh();
      }
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-white">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white font-black text-lg flex items-center justify-center mx-auto shadow-lg">
            🔒
          </div>
          <h1 className="text-xl font-black">Acceso Restringido — Backoffice</h1>
          <p className="text-xs text-slate-400">
            Panel privado de administración de Easy Shop. Protegido con sesión firmada HMAC-SHA256
            y control de intentos.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-300">
              Correo de Administrador / Empleado
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-sm text-white focus:border-brand-500 focus:outline-none"
              placeholder="tu@email.com" autoComplete="username"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-300">Contraseña</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-sm text-white focus:border-brand-500 focus:outline-none"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-sm shadow-lg transition"
          >
            {loading ? "Verificando acceso..." : "Entrar al Panel de Control →"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminLogoutButton({ csrfToken }: { csrfToken: string }) {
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
      className="w-full text-center bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-bold py-2.5 rounded-xl transition"
    >
      🚪 Cerrar Sesión Segura
    </button>
  );
}

