/**
 * Stripe (preparado para el futuro). De momento solo reembolsos por la API REST, sin SDK,
 * para poder devolver pagos de Stripe desde el admin si se configuran las claves.
 *
 *   STRIPE_MODE=test | live
 *   STRIPE_TEST_SECRET_KEY / STRIPE_LIVE_SECRET_KEY   (sk_test_… / sk_live_…)
 *   STRIPE_TEST_PUBLISHABLE_KEY / STRIPE_LIVE_PUBLISHABLE_KEY
 *   STRIPE_TEST_WEBHOOK_SECRET / STRIPE_LIVE_WEBHOOK_SECRET (whsec_…)
 *
 * Para cobrar con Stripe falta: crear un PaymentIntent en /api/checkout (mismo patrón que PayPal,
 * con CheckoutSession), el Payment Element en el carrito y el webhook payment_intent.succeeded.
 */
import crypto from "crypto";

export type StripeMode = "live" | "test";

export interface StripeConfig {
  mode: StripeMode;
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
}

export function currentStripeMode(): StripeMode {
  return (process.env.STRIPE_MODE || "test").toLowerCase() === "live" ? "live" : "test";
}

export function getStripeConfig(mode: StripeMode = currentStripeMode()): StripeConfig | null {
  const up = mode.toUpperCase();
  const secretKey = process.env[`STRIPE_${up}_SECRET_KEY`] || "";
  if (!secretKey) return null;
  return {
    mode,
    secretKey,
    publishableKey: process.env[`STRIPE_${up}_PUBLISHABLE_KEY`] || "",
    webhookSecret: process.env[`STRIPE_${up}_WEBHOOK_SECRET`] || "",
  };
}

async function stripeApi<T>(cfg: StripeConfig, path: string, form: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: new URLSearchParams(form).toString(),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[stripe:${cfg.mode}] POST ${path} → ${res.status} ${data?.error?.code || ""} ${data?.error?.message || ""}`);
    throw new Error(data?.error?.message || `Stripe HTTP ${res.status}`);
  }
  return data as T;
}

/** transactionId puede ser un PaymentIntent (pi_…) o un cargo (ch_…). */
export async function stripeRefund(
  cfg: StripeConfig,
  p: { transactionId: string; amount: number; requestId: string; reason?: string }
) {
  const key = p.transactionId.startsWith("pi_") ? "payment_intent" : "charge";
  const r = await stripeApi<{ id: string; status: string }>(
    cfg,
    "/refunds",
    {
      [key]: p.transactionId,
      amount: String(Math.round(p.amount * 100)),
      ...(p.reason ? { "metadata[motivo]": p.reason.slice(0, 450) } : {}),
    },
    p.requestId
  );
  return { id: r.id, status: r.status === "succeeded" ? "COMPLETED" : r.status.toUpperCase() };
}

/** Verificación de la firma Stripe-Signature (para el futuro webhook). */
export function stripeVerifyWebhook(cfg: StripeConfig, rawBody: string, signatureHeader: string, toleranceSec = 300): boolean {
  if (!cfg.webhookSecret || !signatureHeader) return false;
  const parts = Object.fromEntries(signatureHeader.split(",").map((kv) => kv.split("=") as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", cfg.webhookSecret).update(`${t}.${rawBody}`).digest("hex");
  const given = signatureHeader
    .split(",")
    .filter((kv) => kv.startsWith("v1="))
    .map((kv) => kv.slice(3));
  return given.some((g) => g.length === expected.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(expected)));
}
