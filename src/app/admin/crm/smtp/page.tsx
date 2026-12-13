import React from "react";
import Link from "next/link";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { getSmtpSettingsView } from "@/lib/smtp-config";
import { adminUrl } from "@/lib/urls";
import { AdminSmtpConfigClient } from "@/components/AdminSmtpConfigClient";

export const dynamic = "force-dynamic";

export default async function AdminSmtpPage() {
  const csrfToken = getOrCreateCsrfToken();
  const settings = await getSmtpSettingsView();

  const initial = {
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    username: settings.username,
    passwordSet: settings.passwordSet,
    fromAddress: settings.fromAddress,
    replyTo: settings.replyTo,
    source: settings.source,
    updatedAt: settings.updatedAt ? new Date(settings.updatedAt).toLocaleString("es-ES") : null,
    updatedBy: settings.updatedBy,
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href={adminUrl("/crm")}
          className="text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          ← Volver al CRM
        </Link>
        <span className="text-[11px] text-slate-400">Correo transaccional · Plesk SMTP</span>
      </div>

      <AdminSmtpConfigClient csrfToken={csrfToken} initial={initial} />

      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900">
          🌐 Checklist DNS para usar tu SMTP de Plesk en otro servidor
        </h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          El envío se hace por SMTP saliente desde la tienda hacia tu servidor de Plesk. No necesitas
          cambiar los MX del dominio, pero sí autorizar a ese servidor para enviar en nombre de{" "}
          <strong>example.com</strong>.
        </p>

        <div className="space-y-3 text-xs">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-extrabold text-slate-900 mb-1">1. Buzón y autenticación</p>
            <p className="text-slate-600">
              Crea en Plesk el buzón que usarás como remitente (por ejemplo{" "}
              <code className="bg-white px-1 rounded">no-reply@example.com</code>) y usa esas
              credenciales en el formulario. Host habitual:{" "}
              <code className="bg-white px-1 rounded">mail.example.com</code>.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-extrabold text-slate-900 mb-1">2. Registro SPF (TXT)</p>
            <p className="text-slate-600 mb-1">
              Autoriza la IP del servidor de Plesk. Debe existir un único registro SPF:
            </p>
            <pre className="bg-slate-900 text-emerald-300 rounded-xl p-3 overflow-x-auto">
{`v=spf1 a mx ip4:IP_DEL_SERVIDOR_PLESK ~all`}
            </pre>
            <p className="text-[11px] text-slate-500 mt-1">
              Si Plesk envía a través de un relay/smarthost, usa su <code>include:</code> en lugar de
              la IP. Nunca combines dos registros SPF en el mismo dominio.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-extrabold text-slate-900 mb-1">3. DKIM (TXT)</p>
            <p className="text-slate-600">
              Actívalo en Plesk (Dominios → Correo → DKIM) y copia el registro TXT que genera, con
              selector normalmente{" "}
              <code className="bg-white px-1 rounded">default._domainkey.example.com</code>.
              Sin DKIM los correos suelen acabar en spam.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-extrabold text-slate-900 mb-1">4. DMARC (TXT)</p>
            <pre className="bg-slate-900 text-emerald-300 rounded-xl p-3 overflow-x-auto">
{`_dmarc.example.com  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.com; adkim=s; aspf=s; pct=100"`}
            </pre>
            <p className="text-[11px] text-slate-500 mt-1">
              Empieza con <code>p=none</code> para observar, y pasa a <code>quarantine</code> cuando
              todo funcione.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="font-extrabold text-slate-900 mb-1">5. PTR / Reverse DNS y TLS</p>
            <p className="text-slate-600">
              Configura el PTR de la IP de envío hacia el hostname del correo (por ejemplo{" "}
              <code className="bg-white px-1 rounded">mail.example.com</code>) y usa un
              certificado TLS válido para ese hostname. Puertos recomendados:{" "}
              <strong>587 STARTTLS</strong> o <strong>465 SSL/TLS</strong>.
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4">
            <p className="font-extrabold text-amber-900 mb-1">6. Si el correo del dominio está en otro proveedor</p>
            <p className="text-amber-800">
              Añade el dominio en Plesk Mail o usa un subdominio de envío (por ejemplo{" "}
              <code className="bg-white px-1 rounded">mail.example.com</code>) con su propio SPF y
              DKIM, y ponlo como remitente. Es la opción más segura para no afectar a la reputación
              del dominio principal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
