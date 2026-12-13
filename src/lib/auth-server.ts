import { cookies } from "next/headers";
import {
  generateCsrfToken,
  SessionPayload,
  verifyCsrfToken,
  verifySessionToken,
} from "./security";

export const ADMIN_COOKIE_NAME = "jm_admin_session";
export const CUSTOMER_COOKIE_NAME = "jm_customer_session";
// Backwards-compatible alias
export const SESSION_COOKIE_NAME = ADMIN_COOKIE_NAME;

export function getAdminSession(): SessionPayload | null {
  const cookieStore = cookies();
  const token =
    cookieStore.get(ADMIN_COOKIE_NAME)?.value ||
    cookieStore.get("__Secure-jm_session")?.value ||
    cookieStore.get("__Host-jm_session")?.value;
  if (!token) return null;
  const session = verifySessionToken(token);
  if (!session) return null;
  if (session.role !== "ADMIN" && session.role !== "STAFF") return null;
  return session;
}

export function requireAdminSession(): SessionPayload | null {
  return getAdminSession();
}

export function getCustomerSession(): SessionPayload | null {
  const cookieStore = cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = verifySessionToken(token);
  if (!session || session.role !== "CUSTOMER") return null;
  return session;
}

export function getServerSession(): SessionPayload | null {
  return getAdminSession() || getCustomerSession();
}

export function getOrCreateCsrfToken(): string {
  const session = getServerSession();
  return generateCsrfToken(session?.sub || "anon");
}

/**
 * CSRF para acciones de administración: exige que el token esté firmado con la
 * sesión de administrador. Nunca acepta el token anónimo público (evita CSRF).
 */
export function validateAdminCsrf(csrfHeaderOrBody: string | null | undefined): boolean {
  if (!csrfHeaderOrBody) return false;
  const adminSess = getAdminSession();
  return Boolean(adminSess && verifyCsrfToken(csrfHeaderOrBody, adminSess.sub));
}

export function validateCustomerCsrf(csrfHeaderOrBody: string | null | undefined): boolean {
  if (!csrfHeaderOrBody) return false;
  const custSess = getCustomerSession();
  return Boolean(custSess && verifyCsrfToken(csrfHeaderOrBody, custSess.sub));
}

/** CSRF para sesiones autenticadas (admin o cliente). No acepta anónimos. */
export function validateSessionCsrf(csrfHeaderOrBody: string | null | undefined): boolean {
  return validateAdminCsrf(csrfHeaderOrBody) || validateCustomerCsrf(csrfHeaderOrBody);
}

/**
 * CSRF para flujos públicos (login, registro, checkout): acepta un token
 * anónimo válido además de los de sesión.
 */
export function validateRequestCsrf(csrfHeaderOrBody: string | null | undefined): boolean {
  if (!csrfHeaderOrBody) return false;
  if (validateSessionCsrf(csrfHeaderOrBody)) return true;
  return verifyCsrfToken(csrfHeaderOrBody, "anon");
}
