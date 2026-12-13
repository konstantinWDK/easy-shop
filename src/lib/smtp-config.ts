import { prisma } from "./prisma";
import { decryptSecret, encryptSecret } from "./secrets";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  replyTo: string;
  source: "db" | "env";
}

export const DEFAULT_SMTP_FROM = "Easy Shop <no-reply@example.com>";

export function envSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return {
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure:
      process.env.SMTP_SECURE === "true" ||
      (process.env.SMTP_SECURE !== "false" && Number(process.env.SMTP_PORT || 587) === 465),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || DEFAULT_SMTP_FROM,
    replyTo: process.env.SMTP_REPLY_TO || "",
    source: "env",
  };
}

/**
 * Configuración efectiva de SMTP: prioriza lo guardado en el backoffice y,
 * si no hay nada, usa las variables de entorno.
 */
export async function loadSmtpConfig(): Promise<SmtpConfig | null> {
  try {
    const row = await prisma.smtpSetting.findUnique({ where: { id: 1 } });
    if (row?.host) {
      return {
        host: row.host,
        port: row.port,
        secure: row.secure,
        user: row.username || "",
        pass: row.passwordEnc ? decryptSecret(row.passwordEnc) : "",
        from: row.fromAddress || DEFAULT_SMTP_FROM,
        replyTo: row.replyTo || "",
        source: "db",
      };
    }
  } catch {
    // DB no disponible: usamos entorno
  }
  return envSmtpConfig();
}

export interface SmtpSettingsView {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordSet: boolean;
  fromAddress: string;
  replyTo: string;
  updatedAt: Date | null;
  updatedBy: string | null;
  source: "db" | "env" | "none";
}

export async function getSmtpSettingsView(): Promise<SmtpSettingsView> {
  try {
    const row = await prisma.smtpSetting.findUnique({ where: { id: 1 } });
    if (row?.host) {
      return {
        host: row.host,
        port: row.port,
        secure: row.secure,
        username: row.username || "",
        passwordSet: Boolean(row.passwordEnc),
        fromAddress: row.fromAddress || DEFAULT_SMTP_FROM,
        replyTo: row.replyTo || "",
        updatedAt: row.updatedAt,
        updatedBy: row.updatedBy,
        source: "db",
      };
    }
  } catch {
    // ignore
  }
  const env = envSmtpConfig();
  if (env) {
    return {
      host: env.host,
      port: env.port,
      secure: env.secure,
      username: env.user,
      passwordSet: Boolean(env.pass),
      fromAddress: env.from,
      replyTo: env.replyTo,
      updatedAt: null,
      updatedBy: null,
      source: "env",
    };
  }
  return {
    host: "",
    port: 587,
    secure: false,
    username: "",
    passwordSet: false,
    fromAddress: DEFAULT_SMTP_FROM,
    replyTo: "",
    updatedAt: null,
    updatedBy: null,
    source: "none",
  };
}

export interface SaveSmtpInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  clearPassword?: boolean;
  fromAddress: string;
  replyTo: string;
  updatedBy?: string;
}

export async function saveSmtpSettings(input: SaveSmtpInput): Promise<void> {
  const existing = await prisma.smtpSetting.findUnique({ where: { id: 1 } });
  let passwordEnc = existing?.passwordEnc ?? null;

  if (input.clearPassword) {
    passwordEnc = null;
  } else if (input.password && input.password.trim().length > 0) {
    passwordEnc = encryptSecret(input.password);
  }

  await prisma.smtpSetting.upsert({
    where: { id: 1 },
    update: {
      host: input.host,
      port: input.port,
      secure: input.secure,
      username: input.username || null,
      passwordEnc,
      fromAddress: input.fromAddress || DEFAULT_SMTP_FROM,
      replyTo: input.replyTo || null,
      updatedBy: input.updatedBy || null,
    },
    create: {
      id: 1,
      host: input.host,
      port: input.port,
      secure: input.secure,
      username: input.username || null,
      passwordEnc,
      fromAddress: input.fromAddress || DEFAULT_SMTP_FROM,
      replyTo: input.replyTo || null,
      updatedBy: input.updatedBy || null,
    },
  });
}
