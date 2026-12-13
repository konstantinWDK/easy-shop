import React from "react";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { AdminUpdatesClient } from "@/components/AdminUpdatesClient";

export const dynamic = "force-dynamic";

export default function AdminUpdatesPage() {
  const csrfToken = getOrCreateCsrfToken();
  const configured = Boolean(process.env.COOLIFY_URL && process.env.COOLIFY_API_TOKEN);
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
          Despliega nuevas mejoras de Easy Shop en todas tus tiendas conectadas con un solo clic.
        </p>
      </div>
      <AdminUpdatesClient configured={configured} targets={targets} csrfToken={csrfToken} />
    </div>
  );
}
