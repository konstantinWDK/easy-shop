import { escapeHtml, renderEmailLayout } from "./email-templates";
import { getSiteUrl } from "./mailer";

/**
 * Plantillas de email de estados de pedido y de mensajes, con variables entre llaves.
 * Una línea cuya variable queda vacía (p. ej. {shipping_number} sin número) se elimina.
 */

export const TEMPLATE_VARIABLES: Array<{ key: string; label: string }> = [
  { key: "firstname", label: "Nombre del cliente" },
  { key: "lastname", label: "Apellidos" },
  { key: "order_name", label: "Referencia del pedido" },
  { key: "order_date", label: "Fecha del pedido" },
  { key: "total_paid", label: "Total pagado" },
  { key: "payment", label: "Forma de pago" },
  { key: "state_name", label: "Estado del pedido" },
  { key: "shipping_number", label: "Nº de seguimiento" },
  { key: "tracking_url", label: "URL de seguimiento (Cainiao)" },
  { key: "account_url", label: "Enlace a Mi cuenta" },
  { key: "shop_name", label: "Nombre de la tienda" },
  { key: "shop_url", label: "Web de la tienda" },
];

export interface OrderForTemplate {
  reference: string;
  createdAt: Date;
  totalPaidTaxIncl: unknown;
  paymentMethod: string;
  shippingNumber: string | null;
  supplierTrackingUrl?: string | null;
  customer: { firstName: string; lastName: string } | null;
  state?: { name: string } | null;
}

function buildTrackingUrl(order: OrderForTemplate): string {
  const site = getSiteUrl();
  return `${site}/mi-cuenta`;
}

export function orderVars(order: OrderForTemplate | null, extra: Record<string, string> = {}): Record<string, string> {
  const site = getSiteUrl();
  const base: Record<string, string> = {
    shop_name: "Easy Shop",
    shop_url: site,
    account_url: `${site}/mi-cuenta`,
  };
  if (order) {
    Object.assign(base, {
      firstname: order.customer?.firstName || "",
      lastname: order.customer?.lastName || "",
      order_name: order.reference,
      order_date: new Date(order.createdAt).toLocaleDateString("es-ES"),
      total_paid: `${Number(order.totalPaidTaxIncl || 0).toFixed(2).replace(".", ",")} €`,
      payment: order.paymentMethod || "",
      state_name: order.state?.name || "",
      shipping_number: order.shippingNumber || "",
      tracking_url: buildTrackingUrl(order),
    });
  }
  return { ...base, ...extra };
}

/** Sustituye variables y quita las líneas que se quedan con una variable vacía. */
export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text
    .split("\n")
    .filter((line) => {
      const keys = Array.from(line.matchAll(/\{([a-z_]+)\}/g)).map((m) => m[1]);
      return !keys.some((k) => k in vars && !vars[k]) && !keys.some((k) => !(k in vars));
    })
    .join("\n")
    .replace(/\{([a-z_]+)\}/g, (_, k: string) => vars[k] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Email con el diseño de la tienda a partir de asunto y texto ya rellenados. */
export function renderTemplatedEmail(p: { subject: string; body: string; heading?: string; preheader?: string }) {
  const site = getSiteUrl();
  const paragraphs = p.body.split(/\n\s*\n/).map((para) => para.trim()).filter(Boolean);
  const [first, ...rest] = paragraphs.length ? paragraphs : [""];
  const linkify = (s: string) =>
    escapeHtml(s)
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#7c3aed;">$1</a>')
      .replace(/\n/g, "<br/>");
  const html = renderEmailLayout({
    preheader: p.preheader || p.subject,
    heading: p.heading || p.subject,
    intro: first,
    bodyHtml: rest.map((para) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.7;color:#1e293b;">${linkify(para)}</p>`).join(""),
    ctaLabel: "Ver Mi Cuenta →",
    ctaUrl: `${site}/mi-cuenta`,
  });
  return { subject: p.subject, html, text: `${p.body}\n\n${site}/mi-cuenta\n` };
}

/** Limpia una plantilla .txt de PrestaShop y la deja con las variables de la v2. */
export function convertPrestaShopTemplate(raw: string): string {
  const paras = raw
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && l !== "*")
        .join(" ")
        .replace(/\s+/g, " ")
        .replace(/^\*\s*/, "")
        .trim()
    )
    .filter(Boolean);
  const out: string[] = [];
  for (const p of paras) {
    if (/^\[\{shop_url\}\]$/.test(p)) continue;
    if (/^\{shop_name\} \[\{shop_url\}\]/.test(p)) continue;
    if (/Seguimiento de invitado|guest_tracking_url/i.test(p)) continue;
    if (/\{meta_products\}|\{products\}|\{discounts\}/.test(p)) continue;
    if (/\{history_url\}|\{my_account_url\}/.test(p)) {
      out.push("Puede revisar su pedido y descargar la factura desde su cuenta: {account_url}");
      continue;
    }
    out.push(
      p
        .replace(/refencia/g, "referencia")
        .replace(/de\{shop_name\}/g, "de {shop_name}")
        .replace(/\{followup\} \[\{followup\}\]/g, "{shipping_number}")
        .replace(/\{followup\}/g, "{shipping_number}")
    );
  }
  out.push("Un saludo,\nEl equipo de {shop_name}");
  return out.join("\n\n");
}
