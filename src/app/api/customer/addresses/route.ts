import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCustomerSession, validateRequestCsrf } from "@/lib/auth-server";

const AddressFieldsSchema = z.object({
  alias: z.string().trim().min(1, "El alias es obligatorio (ej. Casa).").max(64),
  firstName: z.string().trim().min(1, "El nombre es obligatorio.").max(100),
  lastName: z.string().trim().min(1, "Los apellidos son obligatorios.").max(100),
  address1: z.string().trim().min(3, "La dirección es obligatoria.").max(255),
  address2: z.string().trim().max(255).optional().nullable(),
  postcode: z.string().trim().max(24).optional().nullable(),
  city: z.string().trim().min(1, "La ciudad es obligatoria.").max(100),
  stateName: z.string().trim().max(100).optional().nullable(),
  countryName: z.string().trim().min(1, "El país es obligatorio.").max(100),
  phoneMobile: z.string().trim().max(32).optional().nullable(),
  dni: z.string().trim().max(32).optional().nullable(),
  csrfToken: z.string().min(10),
});

const UpdateAddressSchema = AddressFieldsSchema.extend({
  id: z.number().int().positive(),
});

const DeleteAddressSchema = z.object({
  id: z.number().int().positive(),
  csrfToken: z.string().min(10),
});

async function requireCustomer(req: NextRequest) {
  const session = getCustomerSession();
  if (!session) return { error: NextResponse.json({ error: "No autenticado." }, { status: 401 }) };
  const customerId = Number(session.sub);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return { error: NextResponse.json({ error: "Sesión no válida." }, { status: 401 }) };
  }
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`cust-addr:${customerId}:${clientIp}`, 30, 60_000)) {
    return {
      error: NextResponse.json({ error: "Demasiadas peticiones. Espera un minuto." }, { status: 429 }),
    };
  }
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, active: true, deleted: true },
  });
  if (!customer || !customer.active || customer.deleted) {
    return { error: NextResponse.json({ error: "Cuenta no disponible." }, { status: 404 }) };
  }
  return { customerId };
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomer(req);
  if ("error" in auth) return auth.error;

  try {
    const raw = await req.json();
    const parsed = AddressFieldsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de dirección inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (!validateRequestCsrf(d.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const created = await prisma.address.create({
      data: {
        customerId: auth.customerId,
        alias: d.alias,
        firstName: d.firstName,
        lastName: d.lastName,
        address1: d.address1,
        address2: d.address2 || null,
        postcode: d.postcode || null,
        city: d.city,
        stateName: d.stateName || null,
        countryName: d.countryName,
        phoneMobile: d.phoneMobile || null,
        dni: d.dni || null,
        active: true,
        deleted: false,
      },
    });

    return NextResponse.json({ ok: true, address: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al guardar la dirección." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireCustomer(req);
  if ("error" in auth) return auth.error;

  try {
    const raw = await req.json();
    const parsed = UpdateAddressSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de dirección inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (!validateRequestCsrf(d.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const existing = await prisma.address.findFirst({
      where: { id: d.id, customerId: auth.customerId, deleted: false },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Dirección no encontrada." }, { status: 404 });
    }

    const updated = await prisma.address.update({
      where: { id: d.id },
      data: {
        alias: d.alias,
        firstName: d.firstName,
        lastName: d.lastName,
        address1: d.address1,
        address2: d.address2 || null,
        postcode: d.postcode || null,
        city: d.city,
        stateName: d.stateName || null,
        countryName: d.countryName,
        phoneMobile: d.phoneMobile || null,
        dni: d.dni || null,
      },
    });

    return NextResponse.json({ ok: true, address: updated });
  } catch {
    return NextResponse.json({ error: "Error al actualizar la dirección." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireCustomer(req);
  if ("error" in auth) return auth.error;

  try {
    const raw = await req.json();
    const parsed = DeleteAddressSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "ID de dirección inválido." }, { status: 400 });
    }

    if (!validateRequestCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const existing = await prisma.address.findFirst({
      where: { id: parsed.data.id, customerId: auth.customerId, deleted: false },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Dirección no encontrada." }, { status: 404 });
    }

    const linkedOrders = await prisma.order.count({
      where: {
        OR: [
          { deliveryAddressId: existing.id },
          { invoiceAddressId: existing.id },
        ],
      },
    });

    if (linkedOrders > 0) {
      await prisma.address.update({
        where: { id: existing.id },
        data: { deleted: true, active: false },
      });
    } else {
      await prisma.address.delete({ where: { id: existing.id } });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error al eliminar la dirección." }, { status: 500 });
  }
}

