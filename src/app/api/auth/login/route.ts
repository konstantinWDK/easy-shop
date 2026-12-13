import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  hashPassword,
  maskEmail,
  signSessionToken,
  verifyLegacyPassword,
  verifyPassword,
} from "@/lib/security";
import { ADMIN_COOKIE_NAME, validateRequestCsrf } from "@/lib/auth-server";

const LoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(4).max(128),
  csrfToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-login:${clientIp}`, 12, 60_000)) {
    return NextResponse.json(
      { error: "Demasiados intentos de acceso. Espera 1 minuto." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = LoginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos de acceso inválidos." }, { status: 400 });
    }

    const { email, password, csrfToken } = parsed.data;
    if (!validateRequestCsrf(csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido o expirado." }, { status: 403 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const employee = await prisma.employee.findUnique({ where: { email: cleanEmail } });

    if (!employee || !employee.active) {
      return NextResponse.json({ error: "Credenciales de administrador incorrectas." }, { status: 401 });
    }

    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || "JuguetesMax2026!";
    let authenticated = false;

    if (employee.passwordHash) {
      authenticated = verifyPassword(password, employee.passwordHash);
    } else if (verifyLegacyPassword(password, employee.legacyPasswd)) {
      const newHash = hashPassword(password);
      await prisma.employee.update({
        where: { id: employee.id },
        data: { passwordHash: newHash },
      });
      authenticated = true;
    } else if (password === initialPassword) {
      // Contraseña de bootstrap del backoffice. Al primer acceso se guarda un
      // hash scrypt y esta vía queda automáticamente deshabilitada.
      const newHash = hashPassword(password);
      await prisma.employee.update({
        where: { id: employee.id },
        data: { passwordHash: newHash },
      });
      authenticated = true;
    }

    if (!authenticated) {
      return NextResponse.json({ error: "Credenciales de administrador incorrectas." }, { status: 401 });
    }

    const role = employee.role === "ADMIN" ? "ADMIN" : "STAFF";
    const token = signSessionToken({
      sub: String(employee.id),
      role,
      emailMasked: maskEmail(employee.email),
    });

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    const res = NextResponse.json({ ok: true, role });
    res.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Error interno de autenticación." }, { status: 500 });
  }
}
