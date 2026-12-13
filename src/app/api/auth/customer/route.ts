import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  hashPassword,
  maskEmail,
  signSessionToken,
  validatePasswordStrength,
  verifyLegacyPassword,
  verifyPassword,
} from "@/lib/security";
import { CUSTOMER_COOKIE_NAME, getCustomerSession, validateRequestCsrf } from "@/lib/auth-server";
import { sendMail } from "@/lib/mailer";
import { welcomeEmail } from "@/lib/email-templates";

const CustomerAuthSchema = z.object({
  action: z.enum(["login", "register"]),
  email: z.string().email().max(255),
  password: z.string().min(6).max(128),
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
  csrfToken: z.string().min(10),
});

export async function GET() {
  const session = getCustomerSession();
  return NextResponse.json({ authenticated: Boolean(session) });
}

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`cust-auth:${clientIp}`, 15, 60_000)) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera un minuto." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = CustomerAuthSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Verifica el correo y la contraseña (mínimo 6 caracteres)." },
        { status: 400 }
      );
    }

    const { action, email, password, firstName, lastName, csrfToken } = parsed.data;
    if (!validateRequestCsrf(csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido o expirado." }, { status: 403 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    if (action === "register") {
      const strength = validatePasswordStrength(password);
      if (!strength.valid) {
        return NextResponse.json({ error: strength.reason }, { status: 400 });
      }

      const existing = await prisma.customer.findUnique({ where: { email: cleanEmail } });
      if (existing) {
        return NextResponse.json(
          { error: "Ya existe una cuenta con este correo electrónico. Inicia sesión." },
          { status: 409 }
        );
      }

      const created = await prisma.customer.create({
        data: {
          email: cleanEmail,
          firstName: (firstName || "Cliente").trim(),
          lastName: (lastName || "").trim(),
          passwordHash: hashPassword(password),
          active: true,
          isGuest: false,
        },
      });

      const welcome = welcomeEmail(created.firstName, created.email);
      await sendMail({
        to: created.email,
        subject: welcome.subject,
        html: welcome.html,
        text: welcome.text,
        log: { kind: "welcome" },
      });

      const token = signSessionToken({
        sub: String(created.id),
        role: "CUSTOMER",
        emailMasked: maskEmail(created.email),
      });

      const res = NextResponse.json({ ok: true });
      res.cookies.set({
        name: CUSTOMER_COOKIE_NAME,
        value: token,
        httpOnly: true,
        secure: isHttps,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    // action === "login"
    const customer = await prisma.customer.findUnique({ where: { email: cleanEmail } });
    if (!customer || !customer.active) {
      return NextResponse.json({ error: "Credenciales de cliente incorrectas." }, { status: 401 });
    }

    let authenticated = false;
    if (customer.passwordHash) {
      authenticated = verifyPassword(password, customer.passwordHash);
    } else if (verifyLegacyPassword(password, customer.legacyPasswd)) {
      // Cuenta migrada de PrestaShop: verifica el hash bcrypt original y lo
      // re-hashea a scrypt para futuras sesiones (migración transparente).
      const newHash = hashPassword(password);
      await prisma.customer.update({
        where: { id: customer.id },
        data: { passwordHash: newHash },
      });
      authenticated = true;
    }

    if (!authenticated) {
      return NextResponse.json({ error: "Credenciales de cliente incorrectas." }, { status: 401 });
    }

    const token = signSessionToken({
      sub: String(customer.id),
      role: "CUSTOMER",
      emailMasked: maskEmail(customer.email),
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      name: CUSTOMER_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Error procesando autenticación." }, { status: 500 });
  }
}

