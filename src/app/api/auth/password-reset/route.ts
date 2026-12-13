import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateRequestCsrf } from "@/lib/auth-server";
import { hashPassword, validatePasswordStrength } from "@/lib/security";
import { sendMail, getSiteUrl } from "@/lib/mailer";
import { renderEmailLayout } from "@/lib/email-templates";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

const RequestSchema = z.object({
  action: z.literal("request"),
  email: z.string().email().max(255),
  csrfToken: z.string().min(10),
});

const ResetSchema = z.object({
  action: z.literal("reset"),
  token: z.string().min(20).max(80),
  password: z.string().min(6).max(128),
  csrfToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";

  const raw = await req.json().catch(() => null);
  if (!raw?.action) {
    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  }

  if (raw.action === "request") {
    if (!checkRateLimit(`pw-reset-req:${clientIp}`, 5, 60_000)) {
      return NextResponse.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429 });
    }

    const parsed = RequestSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    if (!validateRequestCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Sesión expirada, recarga la página." }, { status: 403 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, firstName: true, active: true },
    });

    // Always return success to prevent email enumeration
    if (!customer || !customer.active) {
      return NextResponse.json({ ok: true });
    }

    const token = crypto.randomBytes(32).toString("hex");
    await prisma.passwordResetToken.create({
      data: {
        customerId: customer.id,
        token,
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      },
    });

    const siteUrl = getSiteUrl();
    const resetUrl = `${siteUrl}/mi-cuenta/nueva-contrasena?token=${token}`;

    await sendMail({
      to: email,
      subject: "Recuperación de contraseña — Easy Shop",
      html: renderEmailLayout({
        preheader: "Restablece tu contraseña en Easy Shop.",
        heading: "Recuperación de contraseña",
        intro: `Hola ${customer.firstName || "cliente"}, has solicitado restablecer tu contraseña en Easy Shop.`,
        bodyHtml: `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#475569;">Haz clic en el botón de abajo para crear una nueva contraseña. Este enlace caduca en 1 hora; si no solicitaste este cambio, puedes ignorar este correo.</p>`,
        ctaLabel: "Crear nueva contraseña →",
        ctaUrl: resetUrl,
        footerNote: "Solicitud de restablecimiento de contraseña en example.com.",
      }),
      text: `Hola ${customer.firstName},\n\nHas solicitado restablecer tu contraseña en Easy Shop.\n\nHaz clic en el siguiente enlace para crear una nueva contraseña:\n\n${resetUrl}\n\nEste enlace caduca en 1 hora. Si no has solicitado este cambio, puedes ignorar este correo.\n\nUn saludo,\nEl equipo de Easy Shop`,
      log: { kind: "other", customerId: customer.id },
    });

    return NextResponse.json({ ok: true });
  }

  if (raw.action === "reset") {
    if (!checkRateLimit(`pw-reset-do:${clientIp}`, 10, 60_000)) {
      return NextResponse.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429 });
    }

    const parsed = ResetSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    if (!validateRequestCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Sesión expirada, recarga la página." }, { status: 403 });
    }

    const strength = validatePasswordStrength(parsed.data.password);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.reason }, { status: 400 });
    }

    const record = await prisma.passwordResetToken.findUnique({
      where: { token: parsed.data.token },
      include: { customer: { select: { id: true, active: true } } },
    });

    if (!record || record.usedAt || record.expiresAt < new Date() || !record.customer.active) {
      return NextResponse.json(
        { error: "El enlace ha caducado o ya ha sido utilizado. Solicita uno nuevo." },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.customer.update({
        where: { id: record.customerId },
        data: { passwordHash: hashPassword(parsed.data.password) },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
