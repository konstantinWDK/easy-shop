"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export function PasswordResetRequestForm({ csrfToken }: { csrfToken: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setErrorMsg("");

    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request",
          email: fd.get("email"),
          csrfToken,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Error al enviar la solicitud");
      }
      setStatus("ok");
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Error desconocido");
    }
  }

  if (status === "ok") {
    return (
      <div className="rounded-lg bg-green-50 border border-green-200 p-6 text-center">
        <p className="text-green-800 font-semibold">Correo enviado</p>
        <p className="text-green-700 text-sm mt-2">
          Si existe una cuenta con ese correo, recibirás un enlace para restablecer
          tu contraseña. Revisa también la carpeta de spam.
        </p>
        <Link href="/mi-cuenta" className="text-blue-600 hover:underline text-sm mt-4 inline-block">
          Volver al inicio de sesión
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status === "error" && (
        <div className="rounded bg-red-50 border border-red-200 p-3 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      <div>
        <label htmlFor="reset-email" className="block text-sm font-medium text-gray-700 mb-1">
          Email
        </label>
        <input
          id="reset-email"
          name="email"
          type="email"
          required
          maxLength={255}
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
      </div>

      <button
        type="submit"
        disabled={status === "sending"}
        className="w-full bg-blue-600 text-white px-4 py-2.5 rounded font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors"
      >
        {status === "sending" ? "Enviando..." : "Enviar enlace de recuperación"}
      </button>

      <p className="text-center text-sm text-gray-500">
        <Link href="/mi-cuenta" className="text-blue-600 hover:underline">
          Volver al inicio de sesión
        </Link>
      </p>
    </form>
  );
}
