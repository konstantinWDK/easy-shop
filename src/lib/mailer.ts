import nodemailer, { type Transporter } from "nodemailer";
import { DEFAULT_SMTP_FROM, loadSmtpConfig, type SmtpConfig } from "./smtp-config";
import { prisma } from "./prisma";

let cachedTransporter: { key: string; transporter: Transporter } | null = null;

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "https://example.com";
  return raw.replace(/\/$/, "");
}

function configKey(config: SmtpConfig): string {
  return [
    config.host,
    config.port,
    config.secure ? "1" : "0",
    config.user,
    config.pass,
  ].join("|");
}

function buildTransporter(config: SmtpConfig): Transporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
}

function getTransporter(config: SmtpConfig): Transporter {
  const key = configKey(config);
  if (cachedTransporter?.key === key) return cachedTransporter.transporter;
  const transporter = buildTransporter(config);
  cachedTransporter = { key, transporter };
  return transporter;
}

/** Invalida la conexión cacheada (tras guardar nueva configuración). */
export function resetMailerCache(): void {
  cachedTransporter = null;
}

export async function isMailConfigured(): Promise<boolean> {
  return Boolean(await loadSmtpConfig());
}

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  /** Para que la respuesta quede en el mismo hilo en el correo del cliente. */
  inReplyTo?: string;
  references?: string[];
  /** Si es true, no crea una nueva fila en EmailLog (útil al reenviar un registro existente). */
  skipLog?: boolean;
  /** Para el registro de envíos (apartado "Emails enviados" y ficha del cliente). */
  log?: {
    kind: "order_confirmation" | "order_state" | "order_message" | "crm_reply" | "refund" | "welcome" | "test" | "other";
    orderId?: number | null;
    customerId?: number | null;
    threadId?: number | null;
  };
}

export interface SendMailResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  /** Message-ID del correo enviado (para enlazar las respuestas del cliente). */
  messageId?: string;
}

async function deliver(
  transporter: Transporter,
  config: SmtpConfig,
  input: SendMailInput
): Promise<SendMailResult> {
  try {
    const info = await transporter.sendMail({
      from: config.from || DEFAULT_SMTP_FROM,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      replyTo: input.replyTo || config.replyTo || undefined,
      inReplyTo: input.inReplyTo,
      references: input.references?.length ? input.references : undefined,
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error desconocido de SMTP";
    console.error(`[mail] Error enviando a ${input.to}:`, message);
    return { ok: false, error: message };
  }
}

/**
 * Envía un email usando la configuración efectiva (BD del backoffice o entorno).
 * Nunca lanza: un fallo de correo no debe romper registros ni compras.
 */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  const config = await loadSmtpConfig();
  let result: SendMailResult;
  if (!config) {
    console.warn(`[mail] SMTP no configurado. Email omitido: "${input.subject}" -> ${input.to}`);
    result = { ok: false, skipped: true };
  } else {
    result = await deliver(getTransporter(config), config, input);
  }
  if (!input.skipLog) {
    await logEmail(input, result);
  }
  return result;
}

async function logEmail(input: SendMailInput, result: SendMailResult) {
  try {
    let customerId = input.log?.customerId ?? null;
    if (!customerId) {
      const c = await prisma.customer.findFirst({ where: { email: input.to.toLowerCase() }, select: { id: true } });
      customerId = c?.id ?? null;
    }
    await prisma.emailLog.create({
      data: {
        to: input.to.toLowerCase(),
        subject: input.subject.slice(0, 500),
        kind: input.log?.kind || "other",
        status: result.ok ? "SENT" : result.skipped ? "SKIPPED" : "FAILED",
        error: result.error || null,
        messageId: result.messageId || null,
        bodyText: input.text?.slice(0, 20000) || null,
        orderId: input.log?.orderId ?? null,
        customerId,
        threadId: input.log?.threadId ?? null,
      },
    });
  } catch (err) {
    console.error("[mail] No se pudo registrar el envío:", err instanceof Error ? err.message : err);
  }
}

/** Verifica la conexión con una configuración concreta (sin guardarla). */
export async function verifySmtpConfig(config: SmtpConfig): Promise<SendMailResult> {
  try {
    await buildTransporter(config).verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo conectar" };
  }
}

/** Envía un correo de prueba con una configuración concreta (sin guardarla). */
export async function sendTestMail(
  config: SmtpConfig,
  input: SendMailInput
): Promise<SendMailResult> {
  return deliver(buildTransporter(config), config, input);
}
