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
  website: z.string().max(200).optional(),
  formStartedAt: z.number().int().positive().optional(),
});

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "yopmail.com",
  "10minutemail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
]);

function extractClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

function looksLikeBotName(value: string): boolean {
  const s = value.trim();
  if (!s) return false;
  if (/https?:\/\/|www\.|\.(com|net|org|ru|xyz|info|biz)\b/i.test(s)) return true;
  if (/[0-9]{3,}/.test(s)) return true;
  for (const token of s.split(/\s+/)) {
    if (token.length >= 12) {
      let caseSwitches = 0;
      for (let i = 1; i < token.length; i++) {
        const prevLower = token[i - 1] >= "a" && token[i - 1] <= "z";
        const currUpper = token[i] >= "A" && token[i] <= "Z";
        if (prevLower && currUpper) caseSwitches++;
      }
      if (caseSwitches >= 3) return true;
      const letters = token.replace(/[^a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]/g, "");
      const vowels = letters.match(/[aeiouáéíóúüAEIOUÁÉÍÓÚÜ]/g)?.length || 0;
      if (letters.length >= 16 && vowels / letters.length < 0.18) return true;
    }
    if (/[bcdfghjklmnpqrstvwxyz]{6,}/i.test(token)) return true;
  }
  return false;
}

export async function GET() {
  const session = getCustomerSession();
  return NextResponse.json({ authenticated: Boolean(session) });
}

export async function POST(req: NextRequest) {
  const clientIp = extractClientIp(req);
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

    const { action, email, password, firstName, lastName, csrfToken, website, formStartedAt } =
      parsed.data;
    if (!validateRequestCsrf(csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido o expirado." }, { status: 403 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    if (action === "register") {
      if (website && website.trim().length > 0) {
        return NextResponse.json({ error: "No se pudo completar el registro." }, { status: 400 });
      }
      if (typeof formStartedAt === "number") {
        const elapsed = Date.now() - formStartedAt;
        if (elapsed < 1500 || elapsed > 24 * 60 * 60_000) {
          return NextResponse.json(
            { error: "Envío demasiado rápido. Inténtalo de nuevo." },
            { status: 400 }
          );
        }
      }
      if (!checkRateLimit(`cust-reg:${clientIp}`, 3, 15 * 60_000)) {
        return NextResponse.json(
          { error: "Demasiados registros desde tu conexión. Inténtalo más tarde." },
          { status: 429 }
        );
      }
      if (!checkRateLimit("cust-reg:global", 25, 10 * 60_000)) {
        return NextResponse.json(
          { error: "Servicio temporalmente saturado. Inténtalo en unos minutos." },
          { status: 429 }
        );
      }

      const emailDomain = cleanEmail.split("@")[1] || "";
      if (DISPOSABLE_DOMAINS.has(emailDomain)) {
        return NextResponse.json(
          { error: "Por favor utiliza un correo electrónico permanente." },
          { status: 400 }
        );
      }

      const cleanFirst = (firstName || "").trim();
      const cleanLast = (lastName || "").trim();
      if (cleanFirst.length < 2 || cleanLast.length < 2) {
        return NextResponse.json(
          { error: "Introduce tu nombre y apellidos reales." },
          { status: 400 }
        );
      }
      if (
        looksLikeBotName(cleanFirst) ||
        looksLikeBotName(cleanLast) ||
        (cleanFirst.length > 8 && cleanFirst.toLowerCase() === cleanLast.toLowerCase())
      ) {
        return NextResponse.json(
          { error: "Nombre o apellidos no válidos." },
          { status: 400 }
        );
      }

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
          firstName: cleanFirst,
          lastName: cleanLast,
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

