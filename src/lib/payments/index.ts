import { currentPayPalMode, getPayPalConfig, paypalRefundCapture } from "./paypal";
import { currentStripeMode, getStripeConfig, stripeRefund } from "./stripe";

/**
 * Punto único para operar con pasarelas desde el resto de la app.
 * Añadir una pasarela = añadir su caso aquí (reembolso) y su flujo de cobro en /api/checkout.
 */

export type ProviderId = "paypal" | "stripe";

export interface PaymentModeInfo {
  provider: ProviderId;
  configured: boolean;
  testMode: boolean;
  label: string;
}

export function paymentModes(): PaymentModeInfo[] {
  const pp = currentPayPalMode();
  const st = currentStripeMode();
  return [
    { provider: "paypal", configured: Boolean(getPayPalConfig(pp)), testMode: pp === "sandbox", label: pp === "sandbox" ? "PayPal SANDBOX" : "PayPal LIVE" },
    { provider: "stripe", configured: Boolean(getStripeConfig(st)), testMode: st === "test", label: st === "test" ? "Stripe TEST" : "Stripe LIVE" },
  ];
}

/** ¿La tienda está cobrando en modo pruebas? (se muestra un aviso en la tienda y el admin) */
export function checkoutInTestMode(): boolean {
  return currentPayPalMode() === "sandbox";
}

export function canRefundOnline(provider: string, testMode: boolean): boolean {
  if (provider === "paypal") return Boolean(getPayPalConfig(testMode ? "sandbox" : "live"));
  if (provider === "stripe") return Boolean(getStripeConfig(testMode ? "test" : "live"));
  return false;
}

/** Reembolso por la pasarela del pago original, en el mismo modo (sandbox/live) en que se cobró. */
export async function refundOnline(p: {
  provider: string;
  testMode: boolean;
  transactionId: string;
  amount: number;
  requestId: string;
  note?: string;
}): Promise<{ id: string; status: string }> {
  if (p.provider === "paypal") {
    const cfg = getPayPalConfig(p.testMode ? "sandbox" : "live");
    if (!cfg) throw new Error(`Faltan credenciales de PayPal ${p.testMode ? "sandbox" : "live"}.`);
    return paypalRefundCapture(cfg, { captureId: p.transactionId, amount: p.amount, note: p.note, requestId: p.requestId });
  }
  if (p.provider === "stripe") {
    const cfg = getStripeConfig(p.testMode ? "test" : "live");
    if (!cfg) throw new Error(`Faltan claves de Stripe ${p.testMode ? "test" : "live"}.`);
    return stripeRefund(cfg, { transactionId: p.transactionId, amount: p.amount, requestId: p.requestId, reason: p.note });
  }
  throw new Error(`Los pagos de ${p.provider} no se pueden reembolsar desde la tienda.`);
}
