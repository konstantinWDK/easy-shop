"use client";

import React, { useState } from "react";

export interface SmtpInitial {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordSet: boolean;
  fromAddress: string;
  replyTo: string;
  source: "db" | "env" | "none";
  updatedAt: string | null;
  updatedBy: string | null;
}

type Status = { kind: "idle" | "ok" | "error"; message: string };

export function AdminSmtpConfigClient({
  csrfToken,
  initial,
}: {
  csrfToken: string;
  initial: SmtpInitial;
}) {
  const [host, setHost] = useState(initial.host);
  const [port, setPort] = useState(String(initial.port));
  const [secure, setSecure] = useState(initial.secure);
  const [username, setUsername] = useState(initial.username);
  const [password, setPassword] = useState("");
  const [fromAddress, setFromAddress] = useState(initial.fromAddress);
  const [replyTo, setReplyTo] = useState(initial.replyTo);
  const [passwordSet, setPasswordSet] = useState(initial.passwordSet);
  const [source, setSource] = useState(initial.source);
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const [updatedBy, setUpdatedBy] = useState(initial.updatedBy);

  const [testTo, setTestTo] = useState(initial.username || "");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<"verify" | "send" | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle", message: "" });

  function applySettings(data: {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    passwordSet: boolean;
    fromAddress: string;
    replyTo: string;
    source: "db" | "env" | "none";
    updatedAt: string | null;
    updatedBy: string | null;
  }) {
    setHost(data.host);
    setPort(String(data.port));
    setSecure(data.secure);
    setUsername(data.username);
    setPasswordSet(data.passwordSet);
    setFromAddress(data.fromAddress);
    setReplyTo(data.replyTo);
    setSource(data.source);
    setUpdatedAt(data.updatedAt);
    setUpdatedBy(data.updatedBy);
    setPassword("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus({ kind: "idle", message: "" });
    try {
      const res = await fetch("/api/admin/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          host,
          port: Number(port),
          secure,
          username,
          password,
          fromAddress,
          replyTo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ kind: "error", message: data?.error || "No se pudo guardar." });
        return;
      }
      applySettings({
        ...data.settings,
        updatedAt: data.settings.updatedAt
          ? new Date(data.settings.updatedAt).toLocaleString("es-ES")
          : null,
      });
      setStatus({ kind: "ok", message: "Configuración SMTP guardada correctamente." });
    } catch {
      setStatus({ kind: "error", message: "Error de conexión con el servidor." });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(mode: "verify" | "send") {
    if (mode === "send" && !testTo.trim()) {
      setStatus({ kind: "error", message: "Indica el email de destino para la prueba." });
      return;
    }
    setTesting(mode);
    setStatus({ kind: "idle", message: "" });
    try {
      const res = await fetch("/api/admin/smtp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csrfToken,
          mode,
          to: mode === "send" ? testTo.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus({
          kind: "error",
          message: data?.error || "La prueba de SMTP ha fallado.",
        });
        return;
      }
      setStatus({
        kind: "ok",
        message:
          mode === "verify"
            ? "Conexión SMTP correcta. El servidor responde."
            : `Email de prueba enviado a ${testTo}.`,
      });
    } catch {
      setStatus({ kind: "error", message: "Error de conexión con el servidor." });
    } finally {
      setTesting(null);
    }
  }

  const sourceLabel =
    source === "db"
      ? "Configuración guardada en el panel"
      : source === "env"
      ? "Variables de entorno (.env)"
      : "Sin configurar";

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-purple-900 to-fuchsia-900 text-white p-6 rounded-3xl shadow-lg">
        <h2 className="text-xl font-black">✉️ Configuración SMTP</h2>
        <p className="text-xs text-slate-300 mt-1 max-w-2xl">
          Conecta el servidor de correo de Plesk para enviar bienvenidas, confirmaciones de compra y
          respuestas del CRM a tus clientes.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="bg-white/15 px-3 py-1 rounded-full font-bold">
            Origen: {sourceLabel}
          </span>
          {updatedAt && (
            <span className="bg-white/10 px-3 py-1 rounded-full">
              Actualizado: {updatedAt}
              {updatedBy ? ` · usuario #${updatedBy}` : ""}
            </span>
          )}
        </div>
      </div>

      {status.kind !== "idle" && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border ${
            status.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {status.message}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Servidor SMTP *</label>
            <input
              required
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="mail.example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Puerto *</label>
              <input
                required
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Seguridad</label>
              <select
                value={secure ? "ssl" : "starttls"}
                onChange={(e) => setSecure(e.target.value === "ssl")}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              >
                <option value="starttls">STARTTLS (587)</option>
                <option value="ssl">SSL/TLS (465)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Usuario SMTP</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="no-reply@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Contraseña SMTP {passwordSet ? "(guardada)" : ""}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={passwordSet ? "•••••••• (dejar vacío para mantener)" : "Contraseña del buzón"}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              autoComplete="new-password"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Remitente (From) *</label>
            <input
              required
              value={fromAddress}
              onChange={(e) => setFromAddress(e.target.value)}
              placeholder="Easy Shop <no-reply@example.com>"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Responder a (Reply-To)</label>
            <input
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
              placeholder="soporte@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
          >
            {saving ? "Guardando..." : "Guardar configuración"}
          </button>
          <button
            type="button"
            onClick={() => handleTest("verify")}
            disabled={testing !== null}
            className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
          >
            {testing === "verify" ? "Probando..." : "Probar conexión"}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900">Enviar email de prueba</h3>
        <p className="text-xs text-slate-500">
          Usa la configuración guardada. Si funciona, la tienda podrá enviar bienvenidas,
          confirmaciones y respuestas del CRM.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="tu@email.com"
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <button
            type="button"
            onClick={() => handleTest("send")}
            disabled={testing !== null}
            className="bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
          >
            {testing === "send" ? "Enviando..." : "Enviar prueba"}
          </button>
        </div>
      </div>
    </div>
  );
}
