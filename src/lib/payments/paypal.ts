import crypto from "crypto";

/**
 * Cliente de la API REST de PayPal (Orders v2 + Payments v2 + webhooks).
 *
 * Modo: PAYPAL_MODE=sandbox | live (por defecto live).
 *   live    → PAYPAL_LIVE_CLIENT_ID / PAYPAL_LIVE_CLIENT_SECRET / PAYPAL_LIVE_WEBHOOK_ID
 *             (cuenta activa actual para todos los pedidos nuevos)
 *   legacy  → PAYPAL_LEGACY_CLIENT_ID / PAYPAL_LEGACY_CLIENT_SECRET / PAYPAL_LEGACY_WEBHOOK_ID
 *             (cuenta anterior preservada para pedidos ya existentes, reembolsos y consultas)
 *   sandbox → PAYPAL_SANDBOX_CLIENT_ID / PAYPAL_SANDBOX_CLIENT_SECRET / PAYPAL_SANDBOX_WEBHOOK_ID
 */

export type PayPalMode = "live" | "sandbox";

export interface PayPalConfig {
  mode: PayPalMode;
  apiBase: string;
  clientId: string;
  clientSecret: string;
  webhookId: string;
}

export function currentPayPalMode(): PayPalMode {
  const explicit = (process.env.PAYPAL_MODE || "").trim().toLowerCase();
  if (explicit === "sandbox" || explicit === "live") return explicit;
  return (process.env.PAYPAL_API_BASE || "").includes("sandbox") ? "sandbox" : "live";
}

/** Configuración de la cuenta principal de PayPal (todos los pedidos nuevos van aquí). */
export function getPayPalConfig(mode: PayPalMode = currentPayPalMode()): PayPalConfig | null {
  const env = process.env;
  const cfg: PayPalConfig =
    mode === "sandbox"
      ? {
          mode,
          apiBase: "https://api-m.sandbox.paypal.com",
          clientId: env.PAYPAL_SANDBOX_CLIENT_ID || "",
          clientSecret: env.PAYPAL_SANDBOX_CLIENT_SECRET || "",
          webhookId: env.PAYPAL_SANDBOX_WEBHOOK_ID || "",
        }
      : {
          mode,
          apiBase: "https://api-m.paypal.com",
          clientId: env.PAYPAL_LIVE_CLIENT_ID || env.PAYPAL_CLIENT_ID || "",
          clientSecret: env.PAYPAL_LIVE_CLIENT_SECRET || env.PAYPAL_CLIENT_SECRET || "",
          webhookId: env.PAYPAL_LIVE_WEBHOOK_ID || env.PAYPAL_WEBHOOK_ID || "",
        };
  return cfg.clientId && cfg.clientSecret ? cfg : null;
}

/**
 * Credenciales de la cuenta anterior de PayPal.
 * Permite que pedidos ya existentes (reembolsos, consultas, capturas pendientes) sigan funcionando sin error.
 */
export function getLegacyPayPalConfig(mode: PayPalMode = currentPayPalMode()): PayPalConfig | null {
  const env = process.env;
  if (mode !== "live") return null;
  const clientId =
    env.PAYPAL_LEGACY_CLIENT_ID ||
    "AfvJUC3s8C9a_HNUP7VEccU5qH-5qKrhMRKlr4FIWDeZKHjfrhxpw9AcRLUHgFOgP_ajNZiJvr2s88rx";
  const clientSecret =
    env.PAYPAL_LEGACY_CLIENT_SECRET ||
    "EJOisMCV0S7rM-UC8caghEBY9cKgXg_n84ebRnOnsKLyKggHgMcLWf-ksrp5h1wryIVUZF7GRzHzXv2e";
  const webhookId = env.PAYPAL_LEGACY_WEBHOOK_ID || "";
  if (!clientId || !clientSecret) return null;
  return {
    mode: "live",
    apiBase: "https://api-m.paypal.com",
    clientId,
    clientSecret,
    webhookId,
  };
}

function isNotFoundOrUnauthorized(err: any): boolean {
  if (!err) return false;
  const status = Number(err.status || err?.cause?.status || 0);
  const issue = String(err.issue || "").toUpperCase();
  return (
    status === 404 ||
    status === 403 ||
    status === 401 ||
    issue === "RESOURCE_NOT_FOUND" ||
    issue === "INVALID_RESOURCE_ID" ||
    issue === "PERMISSION_DENIED" ||
    issue === "NOT_AUTHORIZED"
  );
}

export class PayPalApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public issue?: string,
    public debugId?: string
  ) {
    super(message);
  }
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

async function accessToken(cfg: PayPalConfig): Promise<string> {
  const cached = tokenCache.get(cfg.clientId);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${cfg.apiBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) throw new PayPalApiError("No se pudo autenticar con PayPal", res.status);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache.set(cfg.clientId, { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 });
  return data.access_token;
}

async function api<T>(cfg: PayPalConfig, method: string, path: string, body?: unknown, requestId?: string): Promise<T> {
  const res = await fetch(`${cfg.apiBase}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(cfg)}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const issue = data?.details?.[0]?.issue || data?.name;
    const desc = data?.details?.[0]?.description || data?.message || `HTTP ${res.status}`;
    console.error(`[paypal:${cfg.mode}] ${method} ${path} → ${res.status} ${issue || ""} ${desc} debug_id=${data?.debug_id || "-"}`);
    throw new PayPalApiError(desc, res.status, issue, data?.debug_id);
  }
  return data as T;
}

const ID_RE = /^[A-Z0-9-]{10,40}$/i;

export interface PayPalOrderSummary {
  id: string;
  status: string; // CREATED / APPROVED / COMPLETED / ...
  amount: number;
  currency: string;
  customId: string | null;
  captureId: string | null;
  captureStatus: string | null; // COMPLETED / PENDING / DECLINED ...
  payerEmail: string | null;
  fundingSource: string | null; // paypal / card
  cardBrand: string | null;
  cardLast4: string | null;
}

function summarize(o: any): PayPalOrderSummary {
  const pu = o?.purchase_units?.[0] || {};
  const cap = pu?.payments?.captures?.[0];
  const amount = cap?.amount || pu?.amount || {};
  const card = o?.payment_source?.card;
  return {
    id: o?.id,
    status: o?.status,
    amount: Number(amount.value),
    currency: amount.currency_code || "",
    customId: pu?.custom_id || cap?.custom_id || null,
    captureId: cap?.id || null,
    captureStatus: cap?.status || null,
    payerEmail: o?.payer?.email_address || o?.payment_source?.paypal?.email_address || null,
    fundingSource: o?.payment_source ? Object.keys(o.payment_source)[0] : null,
    cardBrand: card?.brand || null,
    cardLast4: card?.last_digits || null,
  };
}

/** Crea la orden con el importe calculado en el servidor. customId = id de la sesión de pago. */
export async function paypalCreateOrder(
  cfg: PayPalConfig,
  p: { amount: number; currency?: string; customId: string; invoiceId?: string; description: string }
) {
  const o = await api<any>(
    cfg,
    "POST",
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: p.customId,
          custom_id: p.customId,
          description: p.description.slice(0, 127),
          amount: { currency_code: p.currency || "EUR", value: p.amount.toFixed(2) },
        },
      ],
      // application_context sirve tanto para el botón de PayPal como para el de tarjeta.
      application_context: {
        brand_name: "Easy Shop",
        locale: "es-ES",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    },
    `create-${p.customId}`
  );
  return summarize(o);
}

export async function paypalGetOrder(cfg: PayPalConfig, orderId: string) {
  if (!ID_RE.test(orderId)) throw new PayPalApiError("ID de orden de PayPal inválido", 400);
  try {
    return summarize(await api<any>(cfg, "GET", `/v2/checkout/orders/${encodeURIComponent(orderId)}`));
  } catch (err: any) {
    const legacy = getLegacyPayPalConfig(cfg.mode);
    if (legacy && legacy.clientId !== cfg.clientId && isNotFoundOrUnauthorized(err)) {
      return summarize(await api<any>(legacy, "GET", `/v2/checkout/orders/${encodeURIComponent(orderId)}`));
    }
    throw err;
  }
}

/** Captura idempotente: reintentar con la misma sesión no cobra dos veces. */
export async function paypalCaptureOrder(cfg: PayPalConfig, orderId: string, requestId: string) {
  if (!ID_RE.test(orderId)) throw new PayPalApiError("ID de orden de PayPal inválido", 400);
  try {
    return summarize(
      await api<any>(cfg, "POST", `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, `capture-${requestId}`)
    );
  } catch (err: any) {
    const legacy = getLegacyPayPalConfig(cfg.mode);
    if (legacy && legacy.clientId !== cfg.clientId && isNotFoundOrUnauthorized(err)) {
      return summarize(
        await api<any>(legacy, "POST", `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, `capture-${requestId}`)
      );
    }
    throw err;
  }
}

export async function paypalRefundCapture(
  cfg: PayPalConfig,
  p: { captureId: string; amount: number; currency?: string; note?: string; requestId: string }
) {
  if (!ID_RE.test(p.captureId)) throw new PayPalApiError("ID de captura de PayPal inválido", 400);
  try {
    const r = await api<any>(
      cfg,
      "POST",
      `/v2/payments/captures/${encodeURIComponent(p.captureId)}/refund`,
      {
        amount: { currency_code: p.currency || "EUR", value: p.amount.toFixed(2) },
        ...(p.note ? { note_to_payer: p.note.slice(0, 255) } : {}),
      },
      p.requestId
    );
    return { id: String(r.id), status: String(r.status || "PENDING") };
  } catch (err: any) {
    const legacy = getLegacyPayPalConfig(cfg.mode);
    if (legacy && legacy.clientId !== cfg.clientId && isNotFoundOrUnauthorized(err)) {
      console.log(`[paypal] Capture ${p.captureId} no encontrado en la cuenta actual; reintentando reembolso con la cuenta anterior...`);
      const r = await api<any>(
        legacy,
        "POST",
        `/v2/payments/captures/${encodeURIComponent(p.captureId)}/refund`,
        {
          amount: { currency_code: p.currency || "EUR", value: p.amount.toFixed(2) },
          ...(p.note ? { note_to_payer: p.note.slice(0, 255) } : {}),
        },
        p.requestId
      );
      return { id: String(r.id), status: String(r.status || "PENDING") };
    }
    throw err;
  }
}

async function verifySingleWebhook(cfg: PayPalConfig, headers: Headers, rawBody: string): Promise<boolean> {
  if (!cfg.webhookId) return false;
  const h = (k: string) => headers.get(k) || "";
  if (!h("paypal-transmission-id") || !h("paypal-transmission-sig")) return false;
  try {
    const certHost = new URL(h("paypal-cert-url")).hostname;
    if (!/(^|\.)paypal\.com$/.test(certHost)) return false;
  } catch {
    return false;
  }
  try {
    const r = await api<{ verification_status: string }>(cfg, "POST", "/v1/notifications/verify-webhook-signature", {
      auth_algo: h("paypal-auth-algo"),
      cert_url: h("paypal-cert-url"),
      transmission_id: h("paypal-transmission-id"),
      transmission_sig: h("paypal-transmission-sig"),
      transmission_time: h("paypal-transmission-time"),
      webhook_id: cfg.webhookId,
      webhook_event: JSON.parse(rawBody),
    });
    return r.verification_status === "SUCCESS";
  } catch {
    return false;
  }
}

/** Verifica la firma de un webhook con la API de PayPal (admite cuenta activa y cuenta legacy). */
export async function paypalVerifyWebhook(cfg: PayPalConfig, headers: Headers, rawBody: string): Promise<boolean> {
  if (await verifySingleWebhook(cfg, headers, rawBody)) return true;
  const legacy = getLegacyPayPalConfig(cfg.mode);
  if (legacy && legacy.webhookId && legacy.webhookId !== cfg.webhookId) {
    return await verifySingleWebhook(legacy, headers, rawBody);
  }
  return false;
}

export function newSessionId(): string {
  return `cs_${crypto.randomBytes(12).toString("hex")}`;
}

export async function testPayPalConnection(cfg: PayPalConfig): Promise<{ ok: boolean; appId?: string; error?: string; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await fetch(`${cfg.apiBase}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      cache: "no-store",
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}: ${res.statusText}`, latencyMs };
    }
    const data = await res.json();
    return { ok: true, appId: data.app_id, latencyMs };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Error de red", latencyMs: Date.now() - start };
  }
}
