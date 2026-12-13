import crypto from "crypto";
import fs from "fs";
import bcrypt from "bcryptjs";

let cachedJwtSecret: string | null = null;
let cachedCsrfSecret: string | null = null;

export function getJwtSecret(): string {
  if (process.env.JWT_SECRET_KEY && process.env.JWT_SECRET_KEY.length >= 32) {
    return process.env.JWT_SECRET_KEY;
  }
  if (fs.existsSync("./jwt_secret.txt")) {
    return fs.readFileSync("./jwt_secret.txt", "utf-8").trim();
  }
  if (!cachedJwtSecret) {
    console.warn("Generating ephemeral JWT secret. Instance-isolated!");
    cachedJwtSecret = crypto.randomBytes(32).toString("hex");
  }
  return cachedJwtSecret;
}

export function getCsrfSecret(): string {
  if (process.env.CSRF_SECRET_KEY && process.env.CSRF_SECRET_KEY.length >= 32) {
    return process.env.CSRF_SECRET_KEY;
  }
  if (fs.existsSync("./csrf_secret.txt")) {
    return fs.readFileSync("./csrf_secret.txt", "utf-8").trim();
  }
  if (!cachedCsrfSecret) {
    console.warn("Generating ephemeral CSRF secret. Instance-isolated!");
    cachedCsrfSecret = crypto.randomBytes(32).toString("hex");
  }
  return cachedCsrfSecret;
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  // TODO(security): Integrate leaked password detection (e.g., HaveIBeenPwned k-anonymity API)
  if (typeof password !== "string" || password.length < 8) {
    return { valid: false, reason: "La contraseña debe tener al menos 8 caracteres." };
  }
  if (password.length > 128) {
    return { valid: false, reason: "La contraseña no puede superar los 128 caracteres." };
  }
  return { valid: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Verifica contraseñas heredadas de PrestaShop (bcrypt, habitualmente con prefijo $2y$).
 * Nunca debe usarse como bypass: si el hash no es válido, la autenticación falla.
 */
export function verifyLegacyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!password || !storedHash) return false;
  let normalized = storedHash.trim();
  if (normalized.startsWith("$2y$")) {
    normalized = `$2b$${normalized.slice(4)}`;
  }
  if (!/^\$2[aby]\$/.test(normalized)) return false;
  try {
    return bcrypt.compareSync(password, normalized);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  sub: string;
  role: "ADMIN" | "STAFF" | "CUSTOMER";
  emailMasked: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">, ttlSeconds = 3600 * 8): string {
  // TODO(security): Consider OAuth 2.0 / OIDC providers and MFA for admin accounts
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf-8"));
    if (!header || header.alg !== "HS256") {
      return null;
    }
    const expectedSig = crypto
      .createHmac("sha256", getJwtSecret())
      .update(`${headerB64}.${bodyB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(bodyB64, "base64url").toString("utf-8")) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

const CSRF_TTL_MS = 30 * 60 * 1000;

export function generateCsrfToken(sessionId = "anon"): string {
  const nonce = crypto.randomBytes(16).toString("hex");
  const ts = Date.now().toString(36);
  const mac = crypto
    .createHmac("sha256", getCsrfSecret())
    .update(`${sessionId}:${nonce}:${ts}`)
    .digest("hex");
  return `${nonce}.${ts}.${mac}`;
}

export function verifyCsrfToken(token: string | null | undefined, sessionId = "anon"): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length === 2) {
    // Legacy format without timestamp — accept during rollout, remove after deploy
    const [nonce, macHex] = parts;
    const expected = crypto
      .createHmac("sha256", getCsrfSecret())
      .update(`${sessionId}:${nonce}`)
      .digest();
    const provided = Buffer.from(macHex, "hex");
    if (expected.length !== provided.length) return false;
    return crypto.timingSafeEqual(expected, provided);
  }
  if (parts.length !== 3) return false;
  const [nonce, ts, macHex] = parts;
  const tokenTime = parseInt(ts, 36);
  if (isNaN(tokenTime) || Date.now() - tokenTime > CSRF_TTL_MS) return false;
  const expected = crypto
    .createHmac("sha256", getCsrfSecret())
    .update(`${sessionId}:${nonce}:${ts}`)
    .digest();
  const provided = Buffer.from(macHex, "hex");
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return "***@***";
  const [local, domain] = email.split("@");
  const safeLocal = local.length <= 2 ? `${local[0] || "*"}***` : `${local.slice(0, 2)}***`;
  return `${safeLocal}@${domain}`;
}

export function maskDni(dni: string | null | undefined): string {
  if (!dni || dni.length < 4) return "***";
  return `***${dni.slice(-4)}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone || phone.length < 3) return "***";
  return `*** *** ${phone.slice(-3)}`;
}

/**
 * Convierte descripciones HTML heredadas de PrestaShop en párrafos de texto limpios
 * para renderizar en React JSX con auto-escaping nativo sin usar innerHTML.
 */
export function htmlToSafeParagraphs(html: string | null | undefined): string[] {
  if (!html) return [];
  const withLineBreaks = html
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&oacute;/gi, "ó")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ntilde;/gi, "ñ");

  return withLineBreaks
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
}

