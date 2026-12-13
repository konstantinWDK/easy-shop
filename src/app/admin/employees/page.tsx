import React from "react";
import { prisma } from "@/lib/prisma";
import { maskEmail } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function AdminEmployeesPage() {
  let employees: Array<{
    id: number;
    legacyId: number | null;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    active: boolean;
    createdAt: Date;
  }> = [];

  try {
    employees = await prisma.employee.findMany({
      orderBy: { id: "asc" },
    });
  } catch {
    // DB not initialized
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Gestión de Trabajadores y Permisos ({employees.length})
          </h2>
          <p className="text-xs text-slate-500">
            Personal de administración, almacén y gestión de Easy Shop (RBAC)
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">ID (PS)</th>
                <th className="px-4 py-3">Nombre Completo</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Rol (RBAC)</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-slate-500">
                    #{e.id} (PS:{e.legacyId})
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900">
                    {e.firstName} {e.lastName}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{maskEmail(e.email)}</td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 font-bold">
                      {e.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        e.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {e.active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Ejecuta el script de migración para importar los trabajadores de PrestaShop.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

