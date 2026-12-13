"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

export function PasswordResetForm({ csrfToken }: { csrfToken: string }) {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  if (!token) {
    return (
      <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-6 text-center">
        <p className="text-yellow-800 font-semibold">Enlace no válido</p>
        <p className="text-yellow-700 text-sm mt-2">
          El enlace de recuperación no es válido. Solicita uno nuevo.
        </p>
        <Link
          href="/mi-cuenta/recuperar-contrasena"
          className="text-blue-600 hover:underline text-sm mt-4 inline-block"
        >
          Solicitar nuevo enlace
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setErrorMsg("");

    const fd = new FormData(e.currentTarget);
    const password = fd.get("password") as string;
    const confirm = fd.get("confirm") as string;

    if (password !== confirm) {
      setStatus("error");
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset", token, password, csrfToken }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Error al cambiar la contraseña");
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
        <p className="text-green-800 font-semibold">Contraseña actualizada</p>
        <p className="text-green-700 text-sm mt-2">
          Tu contraseña ha sido cambiada correctamente. Ya puedes iniciar sesión.
        </p>
        <Link href="/mi-cuenta" className="text-blue-600 hover:underline text-sm mt-4 inline-block">
          Iniciar sesión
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
        <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 mb-1">
          Nueva contraseña
        </label>
        <input
          id="new-password"
          name="password"
          type="password"
          required
          minLength={6}
          maxLength={128}
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
      </div>

      <div>
        <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-1">
          Confirmar contraseña
        </label>
        <input
          id="confirm-password"
          name="confirm"
          type="password"
          required
          minLength={6}
          maxLength={128}
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
      </div>

      <button
        type="submit"
        disabled={status === "sending"}
        className="w-full bg-blue-600 text-white px-4 py-2.5 rounded font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors"
      >
        {status === "sending" ? "Guardando..." : "Establecer nueva contraseña"}
      </button>
    </form>
  );
}
