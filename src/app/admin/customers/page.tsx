import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { maskDni, maskEmail, maskPhone } from "@/lib/security";
import { adminUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams?: { q?: string; page?: string };
}) {
  const q = (searchParams?.q || "").trim();
  const page = Math.max(1, Number(searchParams?.page || 1) || 1);
  const pageSize = 25;

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  let total = 0;
  let customers: Array<{
    id: number;
    legacyId: number | null;
    firstName: string;
    lastName: string;
    email: string;
    company: string | null;
    active: boolean;
    isGuest: boolean;
    createdAt: Date;
    addresses: Array<{
      city: string;
      postcode: string | null;
      dni: string | null;
      phone: string | null;
      phoneMobile: string | null;
    }>;
    _count: { orders: number; addresses: number };
  }> = [];

  try {
    total = await prisma.customer.count({ where });
    customers = await prisma.customer.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        addresses: {
          take: 1,
          select: {
            city: true,
            postcode: true,
            dni: true,
            phone: true,
            phoneMobile: true,
          },
        },
        _count: { select: { orders: true, addresses: true } },
      },
    });
  } catch {
    // DB not initialized
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Gestión de Clientes y Direcciones ({total})
          </h2>
          <p className="text-xs text-slate-500">
            Base de datos de clientes migrada de PrestaShop con protección de PII
          </p>
        </div>

        <form method="GET" action="/panel-jmax-8f4k9x/customers" className="flex items-center gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre, apellido o empresa..."
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-64"
          />
          <button
            type="submit"
            className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl"
          >
            Buscar
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">ID (PS)</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Email (Protegido)</th>
                <th className="px-4 py-3">DNI / Teléfono</th>
                <th className="px-4 py-3">Ciudad Principal</th>
                <th className="px-4 py-3">Direcciones</th>
                <th className="px-4 py-3">Pedidos</th>
                <th className="px-4 py-3">Alta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => {
                const addr = c.addresses[0];
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-500">
                      #{c.id}
                      {c.legacyId ? ` (PS:${c.legacyId})` : ""}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      <Link href={adminUrl(`/customers/${c.id}`)} className="text-brand-700 hover:underline">
                        {c.firstName} {c.lastName}
                      </Link>
                      {c.company && (
                        <span className="block text-[10px] text-slate-400">
                          {c.company}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{maskEmail(c.email)}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>DNI: {maskDni(addr?.dni)}</div>
                      <div className="text-[10px] text-slate-400">
                        Tel: {maskPhone(addr?.phoneMobile || addr?.phone)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {addr ? `${addr.postcode || ""} ${addr.city}` : "-"}
                    </td>
                    <td className="px-4 py-3 font-semibold">{c._count.addresses}</td>
                    <td className="px-4 py-3 font-extrabold text-brand-600">
                      {c._count.orders} pedidos
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(c.createdAt).toLocaleDateString("es-ES")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={`/panel-jmax-8f4k9x/customers?page=${page - 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={`/panel-jmax-8f4k9x/customers?page=${page + 1}${
                    q ? `&q=${encodeURIComponent(q)}` : ""
                  }`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                >
                  Siguiente →
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

