import crypto from "crypto";
import { getJwtSecret } from "./security";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.SECRETS_ENCRYPTION_KEY ||
    process.env.JWT_SECRET_KEY ||
    getJwtSecret();
  // Derivamos una clave AES-256 estable de 32 bytes.
  return crypto.createHash("sha256").update(`smtp-encryption:${secret}`).digest();
}

/** Cifra un secreto con AES-256-GCM. Formato: v1:iv:tag:cipher (base64). */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/** Descifra un secreto. Si no tiene el prefijo v1, se devuelve tal cual (legacy). */
export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return "";
  if (!stored.startsWith("v1:")) return stored;
  try {
    const [, ivB64, tagB64, cipherB64] = stored.split(":");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}
