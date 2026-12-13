import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { loadSmtpConfig, DEFAULT_SMTP_FROM, type SmtpConfig } from "@/lib/smtp-config";
import { sendTestMail, verifySmtpConfig } from "@/lib/mailer";
import { renderEmailLayout } from "@/lib/email-templates";

export const dynamic = "force-dynamic";

const TestSchema = z.object({
  csrfToken: z.string().min(10),
  mode: z.enum(["verify", "send"]),
  to: z.string().email().max(255).optional(),
  config: z
    .object({
      host: z.string().min(1).max(255),
      port: z.number().int().min(1).max(65535),
      secure: z.boolean(),
      user: z.string().max(255).optional().default(""),
      pass: z.string().max(512).optional().default(""),
      from: z.string().min(3).max(255),
      replyTo: z.string().max(255).optional().default(""),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-smtp-test:${clientIp}`, 20, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = TestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos de prueba inválidos." }, { status: 400 });
    }
    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    let config: SmtpConfig | null = null;
    if (parsed.data.config) {
      config = { ...parsed.data.config, source: "db" };
    } else {
      config = await loadSmtpConfig();
    }
    if (!config) {
      return NextResponse.json(
        { error: "No hay configuración SMTP guardada todavía." },
        { status: 400 }
      );
    }

    if (parsed.data.mode === "verify") {
      const result = await verifySmtpConfig(config);
      return NextResponse.json(
        { ok: result.ok, error: result.error, message: result.ok ? "Conexión SMTP correcta." : undefined },
        { status: result.ok ? 200 : 400 }
      );
    }

    if (!parsed.data.to) {
      return NextResponse.json({ error: "Indica el email de destino." }, { status: 400 });
    }

    const html = renderEmailLayout({
      preheader: "Prueba de configuración SMTP de Easy Shop.",
      heading: "✅ SMTP configurado correctamente",
      intro:
        "Este es un correo de prueba enviado desde el backoffice de Easy Shop. Si lo estás leyendo, el envío de emails funciona.",
      bodyHtml: `
        <p style="margin:0 0 8px;font-size:13px;color:#334155;"><strong>Servidor:</strong> ${config.host}:${config.port}</p>
        <p style="margin:0 0 8px;font-size:13px;color:#334155;"><strong>Seguridad:</strong> ${
          config.secure ? "SSL/TLS" : "STARTTLS (si está disponible)"
        }</p>
        <p style="margin:0;font-size:13px;color:#334155;"><strong>Remitente:</strong> ${config.from || DEFAULT_SMTP_FROM}</p>`,
      footerNote: "Correo de prueba generado desde el panel de administración.",
    });

    const result = await sendTestMail(config, {
      to: parsed.data.to,
      subject: "Prueba SMTP · Easy Shop",
      html,
      text: `Prueba SMTP de Easy Shop. Servidor: ${config.host}:${config.port}`,
    });

    return NextResponse.json(
      { ok: result.ok, error: result.error, message: result.ok ? "Email de prueba enviado." : undefined },
      { status: result.ok ? 200 : 400 }
    );
  } catch {
    return NextResponse.json({ error: "Error probando la configuración SMTP." }, { status: 500 });
  }
}
