import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerSession,
  validateRequestCsrf,
} from "@/lib/auth-server";
import {
  hashPassword,
  maskEmail,
  signSessionToken,
  validatePasswordStrength,
  verifyLegacyPassword,
  verifyPassword,
} from "@/lib/security";

const UpdateProfileSchema = z.object({
  firstName: z.string().trim().min(1, "El nombre es obligatorio.").max(100),
  lastName: z.string().trim().min(1, "Los apellidos son obligatorios.").max(100),
  email: z.string().trim().email("Correo electrónico no válido.").max(255),
  company: z.string().trim().max(120).optional().nullable(),
  newsletter: z.boolean().optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().max(128).optional(),
  csrfToken: z.string().min(10),
});

const DeleteAccountSchema = z.object({
  password: z.string().min(1, "Introduce tu contraseña para confirmar.").max(128),
  csrfToken: z.string().min(10),
});

function checkCustomerPassword(
  password: string,
  customer: { passwordHash: string | null; legacyPasswd: string | null }
): boolean {
  if (customer.passwordHash) {
    return verifyPassword(password, customer.passwordHash);
  }
  return verifyLegacyPassword(password, customer.legacyPasswd);
}

export async function PATCH(req: NextRequest) {
  const session = getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  const customerId = Number(session.sub);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  }

  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`cust-profile:${customerId}:${clientIp}`, 20, 60_000)) {
    return NextResponse.json(
      { error: "Demasiadas peticiones. Espera un minuto." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = UpdateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      const firstMsg = parsed.error.issues[0]?.message || "Datos inválidos.";
      return NextResponse.json({ error: firstMsg }, { status: 400 });
    }

    const {
      firstName,
      lastName,
      email,
      company,
      newsletter,
      currentPassword,
      newPassword,
      csrfToken,
    } = parsed.data;

    if (!validateRequestCsrf(csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.active || customer.deleted) {
      return NextResponse.json({ error: "Cuenta no disponible." }, { status: 404 });
    }

    const cleanEmail = email.toLowerCase();
    if (cleanEmail !== customer.email) {
      const existing = await prisma.customer.findUnique({
        where: { email: cleanEmail },
        select: { id: true },
      });
      if (existing && existing.id !== customerId) {
        return NextResponse.json(
          { error: "Ya existe otra cuenta registrada con ese correo electrónico." },
          { status: 409 }
        );
      }
    }

    let nextPasswordHash: string | undefined;
    if (newPassword && newPassword.length > 0) {
      if (!currentPassword || !checkCustomerPassword(currentPassword, customer)) {
        return NextResponse.json(
          { error: "La contraseña actual no es correcta." },
          { status: 400 }
        );
      }
      const strength = validatePasswordStrength(newPassword);
      if (!strength.valid) {
        return NextResponse.json({ error: strength.reason }, { status: 400 });
      }
      nextPasswordHash = hashPassword(newPassword);
    }

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: {
        firstName,
        lastName,
        email: cleanEmail,
        company: company ? company : null,
        ...(typeof newsletter === "boolean" ? { newsletter } : {}),
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        company: true,
        newsletter: true,
      },
    });

    const res = NextResponse.json({ ok: true, customer: updated });

    if (cleanEmail !== customer.email) {
      const isHttps =
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https";
      const token = signSessionToken({
        sub: String(updated.id),
        role: "CUSTOMER",
        emailMasked: maskEmail(updated.email),
      });
      res.cookies.set({
        name: CUSTOMER_COOKIE_NAME,
        value: token,
        httpOnly: true,
        secure: isHttps,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return res;
  } catch {
    return NextResponse.json(
      { error: "No se pudieron guardar los cambios." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  const customerId = Number(session.sub);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  }

  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`cust-delete:${customerId}:${clientIp}`, 5, 60_000)) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera un minuto." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = DeleteAccountSchema.safeParse(raw);
    if (!parsed.success) {
      const firstMsg = parsed.error.issues[0]?.message || "Datos inválidos.";
      return NextResponse.json({ error: firstMsg }, { status: 400 });
    }

    if (!validateRequestCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.active || customer.deleted) {
      return NextResponse.json({ error: "Cuenta no encontrada." }, { status: 404 });
    }

    if (!checkCustomerPassword(parsed.data.password, customer)) {
      return NextResponse.json(
        { error: "Contraseña incorrecta. No se ha eliminado la cuenta." },
        { status: 400 }
      );
    }

    const orderCount = await prisma.order.count({ where: { customerId } });

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.deleteMany({ where: { customerId } });

      if (orderCount === 0) {
        await tx.customerThread.updateMany({
          where: { customerId },
          data: { customerId: null },
        });
        await tx.address.deleteMany({ where: { customerId } });
        await tx.customer.delete({ where: { id: customerId } });
      } else {
        // Conservamos integridad fiscal de pedidos existentes anonimizando los datos personales
        await tx.address.updateMany({
          where: { customerId },
          data: { deleted: true, active: false },
        });
        await tx.customer.update({
          where: { id: customerId },
          data: {
            email: `deleted-${customerId}-${Date.now()}@deleted.local`,
            firstName: "Cuenta",
            lastName: "Eliminada",
            passwordHash: null,
            legacyPasswd: null,
            company: null,
            birthday: null,
            note: null,
            newsletter: false,
            optin: false,
            active: false,
            deleted: true,
          },
        });
      }
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      name: CUSTOMER_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "No se pudo eliminar la cuenta." },
      { status: 500 }
    );
  }
}

