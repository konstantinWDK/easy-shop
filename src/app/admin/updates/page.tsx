import React from "react";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { checkCoreUpdate } from "@/lib/core-update";
import { AdminUpdatesClient } from "@/components/AdminUpdatesClient";

export const dynamic = "force-dynamic";

export default async function AdminUpdatesPage() {
  const csrfToken = getOrCreateCsrfToken();
  const initialCore = await checkCoreUpdate();
  const fleetConfigured = Boolean(process.env.COOLIFY_URL && process.env.COOLIFY_API_TOKEN);
  const targets = (process.env.COOLIFY_APP_UUIDS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .map((e) => {
      const [uuid, ...rest] = e.split(":");
      return { uuid: uuid.trim(), name: rest.join(":").trim() || uuid.trim() };
    })
    .filter((t) => t.uuid.length >= 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900">Actualizaciones del Sistema</h1>
        <p className="text-sm text-slate-500 mt-1">
          Comprueba si hay una nueva versión de Easy Shop y actualiza con un clic.
        </p>
      </div>
      <AdminUpdatesClient
        initialCore={initialCore}
        fleetConfigured={fleetConfigured}
        targets={targets}
        csrfToken={csrfToken}
      />
    </div>
  );
}
