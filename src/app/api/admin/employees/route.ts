import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { hashPassword, validatePasswordStrength } from "@/lib/security";

const CreateEmployeeSchema = z.object({
  csrfToken: z.string().min(10),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  role: z.enum(["ADMIN", "STAFF"]),
  active: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-emp:${clientIp}`, 15, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Se requiere rol de Administrador." }, { status: 403 });
  }

  try {
    const raw = await req.json();
    const parsed = CreateEmployeeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos del trabajador inválidos." }, { status: 400 });
    }

    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const strength = validatePasswordStrength(parsed.data.password);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.reason }, { status: 400 });
    }

    const passwordHash = hashPassword(parsed.data.password);
    const emp = await prisma.employee.upsert({
      where: { email: parsed.data.email.toLowerCase() },
      update: {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        passwordHash,
        role: parsed.data.role,
        active: parsed.data.active,
      },
      create: {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        role: parsed.data.role,
        active: parsed.data.active,
      },
    });

    return NextResponse.json({ ok: true, employeeId: emp.id });
  } catch {
    return NextResponse.json({ error: "Error guardando trabajador." }, { status: 500 });
  }
}

