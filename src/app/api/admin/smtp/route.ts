import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { getSmtpSettingsView, saveSmtpSettings } from "@/lib/smtp-config";
import { resetMailerCache } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const settings = await getSmtpSettingsView();
  return NextResponse.json({ ok: true, settings });
}

const SaveSchema = z.object({
  csrfToken: z.string().min(10),
  host: z.string().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  username: z.string().max(255).optional().default(""),
  password: z.string().max(512).optional().default(""),
  clearPassword: z.boolean().optional().default(false),
  fromAddress: z.string().min(3).max(255),
  replyTo: z.string().max(255).optional().default(""),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-smtp:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = SaveSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos de SMTP inválidos." }, { status: 400 });
    }
    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    await saveSmtpSettings({
      host: parsed.data.host,
      port: parsed.data.port,
      secure: parsed.data.secure,
      username: parsed.data.username,
      password: parsed.data.password,
      clearPassword: parsed.data.clearPassword,
      fromAddress: parsed.data.fromAddress,
      replyTo: parsed.data.replyTo,
      updatedBy: session.sub,
    });
    resetMailerCache();

    const settings = await getSmtpSettingsView();
    return NextResponse.json({ ok: true, settings });
  } catch {
    return NextResponse.json({ error: "No se pudo guardar la configuración SMTP." }, { status: 500 });
  }
}
