import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, validatePasswordStrength } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";
import { ADMIN_BASE_PATH } from "@/lib/urls";

export const dynamic = "force-dynamic";

const SetupSchema = z.object({
  storeName: z.string().trim().min(2, "Nombre de tienda demasiado corto").max(80),
  tagline: z.string().trim().max(120).optional().default("Tu tienda online"),
  contactEmail: z.string().trim().email("Email de contacto inválido").max(120),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#111827"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#f59e0b"),
  adminFirstName: z.string().trim().min(1, "Nombre obligatorio").max(60),
  adminLastName: z.string().trim().min(1, "Apellidos obligatorios").max(60),
  adminEmail: z.string().trim().email("Email de administrador inválido").max(120),
  adminPassword: z.string().min(8, "Mínimo 8 caracteres").max(128),
});

export async function GET() {
  try {
    const count = await prisma.employee.count();
    return NextResponse.json({
      needsSetup: count === 0,
      adminPath: ADMIN_BASE_PATH,
    });
  } catch {
    return NextResponse.json(
      { needsSetup: false, dbError: true, error: "Base de datos no disponible." },
      { status: 503 }
    );
  }
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!checkRateLimit(`setup:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429 });
  }

  let existingCount = 0;
  try {
    existingCount = await prisma.employee.count();
  } catch {
    return NextResponse.json(
      { error: "No se pudo conectar con PostgreSQL. Ejecuta 'npx prisma db push' primero." },
      { status: 503 }
    );
  }

  if (existingCount > 0) {
    return NextResponse.json(
      { error: "La tienda ya está instalada. El asistente está bloqueado." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = SetupSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Datos inválidos.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const d = parsed.data;
  const strength = validatePasswordStrength(d.adminPassword);
  if (!strength.valid) {
    return NextResponse.json({ error: strength.reason }, { status: 400 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      const count = await tx.employee.count();
      if (count > 0) {
        throw new Error("ALREADY_INSTALLED");
      }

      await tx.employee.create({
        data: {
          firstName: d.adminFirstName,
          lastName: d.adminLastName,
          email: d.adminEmail.toLowerCase(),
          passwordHash: hashPassword(d.adminPassword),
          role: "ADMIN",
          active: true,
        },
      });

      await tx.storeSetting.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          storeName: d.storeName,
          tagline: d.tagline || "Tu tienda online",
          contactEmail: d.contactEmail.toLowerCase(),
          primaryColor: d.primaryColor,
          accentColor: d.accentColor,
        },
        update: {
          storeName: d.storeName,
          tagline: d.tagline || "Tu tienda online",
          contactEmail: d.contactEmail.toLowerCase(),
          primaryColor: d.primaryColor,
          accentColor: d.accentColor,
        },
      });

      const statesCount = await tx.orderState.count();
      if (statesCount === 0) {
        await tx.orderState.createMany({
          data: [
            { name: "Pago pendiente", color: "#f59e0b", paid: false, shipped: false, delivered: false, position: 1 },
            { name: "Pago aceptado", color: "#10b981", paid: true, shipped: false, delivered: false, position: 2 },
            { name: "En preparación", color: "#3b82f6", paid: true, shipped: false, delivered: false, position: 3 },
            { name: "Enviado", color: "#6366f1", paid: true, shipped: true, delivered: false, position: 4 },
            { name: "Entregado", color: "#059669", paid: true, shipped: true, delivered: true, position: 5 },
            { name: "Cancelado", color: "#ef4444", paid: false, shipped: false, delivered: false, position: 6 },
          ],
        });
      }
    });

    return NextResponse.json(
      {
        ok: true,
        adminPath: ADMIN_BASE_PATH,
        adminEmail: d.adminEmail.toLowerCase(),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "ALREADY_INSTALLED") {
      return NextResponse.json(
        { error: "La tienda ya está instalada." },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "Error al guardar la configuración inicial." },
      { status: 500 }
    );
  }
}
