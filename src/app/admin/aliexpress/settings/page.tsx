import React from "react";
import Link from "next/link";
import { adminUrl } from "@/lib/urls";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { getAeSettingsForUI } from "@/lib/aliexpress";
import { AliExpressSettingsForm } from "@/components/AliExpressSettingsForm";

export const dynamic = "force-dynamic";

export default async function AliExpressSettingsPage({
  searchParams,
}: {
  searchParams?: { ok?: string; error?: string };
}) {
  const csrfToken = getOrCreateCsrfToken();
  const settings = await getAeSettingsForUI();
  const ok = searchParams?.ok === "1";
  const err = searchParams?.error || "";

  return (
    <div className="space-y-5 max-w-2xl">
      <Link href={adminUrl("/aliexpress")} className="text-xs font-bold text-slate-600 hover:text-slate-900">
        ← AliExpress
      </Link>
      <h2 className="text-xl font-black text-slate-900">Configuración AliExpress API</h2>

      {ok && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs font-bold text-emerald-800">
          ✓ Cuenta de AliExpress autorizada y vinculada correctamente.
        </div>
      )}
      {err && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs font-bold text-red-700">
          Error al autorizar AliExpress: <span className="font-mono">{err}</span>
        </div>
      )}

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-2">
        <p className="font-bold">Para conectar tu cuenta de AliExpress necesitas:</p>
        <ol className="list-decimal ml-4 space-y-1">
          <li>Ir a <strong>AliExpress Open Platform</strong> (openservice.aliexpress.com)</li>
          <li>Crear una aplicación de tipo <strong>Dropshipping</strong></li>
          <li>Copiar el <strong>App Key</strong> y <strong>App Secret</strong> aquí abajo</li>
          <li>Pulsar <strong>"Autorizar cuenta"</strong> para vincular tu cuenta de AliExpress</li>
        </ol>
        <p>El token de acceso caduca periódicamente; tendrás que volver a autorizar cuando se avise.</p>
      </div>

      <AliExpressSettingsForm csrfToken={csrfToken} settings={settings} />
    </div>
  );
}
