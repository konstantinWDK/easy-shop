import React from "react";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { loadStoreConfig } from "@/lib/store-config";
import { AdminStoreSettingsClient } from "@/components/AdminStoreSettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminStorePage() {
  const [config, csrfToken] = await Promise.all([
    loadStoreConfig(),
    Promise.resolve(getOrCreateCsrfToken()),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900">Apariencia y Tienda</h1>
        <p className="text-sm text-slate-500 mt-1">
          Personaliza el nombre, logotipo, colores corporativos y textos de tu tienda Easy Shop sin tocar código.
        </p>
      </div>
      <AdminStoreSettingsClient initialConfig={config} csrfToken={csrfToken} />
    </div>
  );
}
