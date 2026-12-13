import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ADMIN_BASE_PATH, adminUrl } from "@/lib/urls";
import { SetupWizardClient } from "@/components/SetupWizardClient";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  let employeeCount = -1;
  try {
    employeeCount = await prisma.employee.count();
  } catch {
    employeeCount = -1;
  }

  if (employeeCount > 0) {
    redirect(adminUrl(""));
  }

  if (employeeCount === -1) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-4">
          <span className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
            Easy Shop · Instalación
          </span>
          <h1 className="text-xl font-black text-white">Base de datos no inicializada</h1>
          <p className="text-sm text-slate-300">
            No se pudo consultar la tabla <code className="text-amber-300">Employee</code> en PostgreSQL.
            Asegúrate de configurar <code className="text-amber-300">DATABASE_URL</code> y ejecutar:
          </p>
          <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-emerald-300 overflow-x-auto">
            npx prisma db push
          </pre>
        </div>
      </div>
    );
  }

  return (
    <SetupWizardClient
      adminPath={ADMIN_BASE_PATH}
      defaultStoreName={process.env.NEXT_PUBLIC_STORE_NAME || "Easy Shop"}
      defaultEmail={process.env.CONTACT_EMAIL || ""}
    />
  );
}
