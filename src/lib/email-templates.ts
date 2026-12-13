import { getSiteUrl } from "./mailer";

export function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(value: number): string {
  return `${Number(value || 0).toFixed(2)} €`;
}

interface LayoutInput {
  preheader: string;
  heading: string;
  intro: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  allowUnsubscribe?: boolean;
}

export function renderEmailLayout({
  preheader,
  heading,
  intro,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  footerNote,
  allowUnsubscribe,
}: LayoutInput): string {
  const site = getSiteUrl();
  const logoUrl = `${site}/legacy-media/logo/my-shop-logo.webp`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:24px 12px;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background-color:#ffffff;border-radius:24px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
        <tr>
          <td style="height:4px;background-color:#ea580c;font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="background-color:#ffffff;border-bottom:1px solid #e2e8f0;padding:24px 30px;text-align:center;">
            <a href="${site}" style="text-decoration:none;display:inline-block;">
              <img src="${logoUrl}" alt="Easy Shop" height="50" style="height:50px;width:auto;display:block;margin:0 auto;background-color:#ffffff;" />
            </a>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 30px 10px;">
            <h1 style="margin:0 0 12px;font-size:23px;line-height:1.25;font-weight:800;color:#0f172a;">${escapeHtml(heading)}</h1>
            <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#475569;">${escapeHtml(intro)}</p>
            ${bodyHtml}
          </td>
        </tr>
        ${
          ctaLabel && ctaUrl
            ? `<tr>
          <td style="padding:8px 30px 30px;">
            <a href="${ctaUrl}" style="display:inline-block;background-color:#ea580c;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:14px 26px;border-radius:12px;">${escapeHtml(
              ctaLabel
            )}</a>
          </td>
        </tr>`
            : ""
        }
        <tr>
          <td style="padding:0 30px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;">
              <tr>
                <td width="33%" align="center" style="padding:12px 6px;font-size:11px;font-weight:700;color:#334155;">🚚 Envío con seguimiento</td>
                <td width="34%" align="center" style="padding:12px 6px;font-size:11px;font-weight:700;color:#334155;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">🔒 Pago 100% Seguro</td>
                <td width="33%" align="center" style="padding:12px 6px;font-size:11px;font-weight:700;color:#334155;">💬 Atención Cercana</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background-color:#0f172a;padding:24px 30px;text-align:center;">
            <p style="margin:0 0 8px;color:#ffffff;font-size:12px;font-weight:800;">Easy Shop · Tiendas MAX</p>
            <p style="margin:0 0 10px;color:#cbd5e1;font-size:11px;line-height:1.6;">
              ${escapeHtml(
                footerNote ||
                  "Recibes este correo porque realizaste una compra o creaste una cuenta en example.com."
              )}
            </p>
            ${
              allowUnsubscribe
                ? `<p style="margin:0 0 12px;color:#e2e8f0;font-size:11px;line-height:1.6;">
              Si se trata de un correo informativo y deseas darte de baja, puedes gestionar tus preferencias desde <a href="${site}/mi-cuenta" style="color:#fbbf24;text-decoration:underline;font-weight:700;">Mi Cuenta</a> o escribir a <a href="mailto:info@example.com?subject=Baja%20de%20comunicaciones" style="color:#fbbf24;text-decoration:underline;font-weight:700;">info@example.com</a>.
            </p>`
                : ""
            }
            <p style="margin:0 0 12px;color:#94a3b8;font-size:10px;line-height:1.55;text-align:left;border-top:1px solid #1e293b;padding-top:12px;">
              <strong style="color:#cbd5e1;">Aviso Legal y Protección de Datos (RGPD / LSSI-CE):</strong> Responsable: <strong>Tiendas MAX (Easy Shop)</strong> · Contacto: <a href="mailto:info@example.com" style="color:#fbbf24;text-decoration:none;">info@example.com</a> · Web: ${site}. Este mensaje y sus posibles archivos adjuntos son confidenciales y están dirigidos exclusivamente a su destinatario. Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición y portabilidad, así como solicitar la baja de comunicaciones informativas, en <a href="${site}/mi-cuenta" style="color:#fbbf24;text-decoration:underline;">Mi Cuenta</a> o mediante correo a info@example.com.
            </p>
            <p style="margin:0;color:#94a3b8;font-size:11px;">
              <a href="${site}/info/aviso-legal" style="color:#fbbf24;text-decoration:none;font-weight:700;">Aviso Legal</a>
              &nbsp;·&nbsp;
              <a href="${site}/info/lopd-y-cookies" style="color:#fbbf24;text-decoration:none;font-weight:700;">Privacidad</a>
              &nbsp;·&nbsp;
              <a href="${site}/info/envios" style="color:#fbbf24;text-decoration:none;font-weight:700;">Envíos</a>
              &nbsp;·&nbsp;
              <a href="${site}/info/contacto" style="color:#fbbf24;text-decoration:none;font-weight:700;">Contacto</a>
              &nbsp;·&nbsp;
              <a href="${site}/mi-cuenta" style="color:#fbbf24;text-decoration:none;font-weight:700;">Mi Cuenta</a>
            </p>
          </td>
        </tr>
      </table>
      <p style="max-width:620px;margin:16px auto 0;color:#94a3b8;font-size:10px;line-height:1.5;text-align:center;">
        © ${new Date().getFullYear()} Easy Shop · Todos los derechos reservados.
      </p>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export function welcomeEmail(firstName: string, email: string) {
  const site = getSiteUrl();
  const name = firstName?.trim() || "amigo/a";
  const html = renderEmailLayout({
    preheader: "Tu cuenta en Easy Shop ya está activa. ¡Bienvenido/a!",
    heading: `¡Bienvenido/a a Easy Shop, ${name}! 🧸`,
    intro:
      "Tu cuenta ya está creada. A partir de ahora podrás seguir tus pedidos, guardar direcciones y consultar tus facturas desde tu área privada.",
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
        <tr>
          <td style="padding:18px;background-color:#faf5ff;border:1px solid #e9d5ff;border-radius:16px;font-size:13px;line-height:1.85;color:#4c1d95;">
            ✅ Pago seguro con Tarjeta (Redsys) y PayPal<br/>
            ✅ Seguimiento de pedidos en tiempo real<br/>
            ✅ Facturas disponibles al instante<br/>
            ✅ Atención al cliente directa desde tu cuenta
          </td>
        </tr>
      </table>
      <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#475569;">
        Cuenta asociada: <strong style="color:#0f172a;">${escapeHtml(email)}</strong>
      </p>`,
    ctaLabel: "Entrar a Mi Cuenta →",
    ctaUrl: `${site}/mi-cuenta`,
    allowUnsubscribe: true,
  });

  const text = `¡Bienvenido/a a Easy Shop, ${name}!\n\nTu cuenta (${email}) ya está activa.\nAccede a Mi Cuenta: ${site}/mi-cuenta\n`;
  return { subject: "¡Bienvenido/a a Easy Shop! 🧸", html, text };
}

export interface OrderEmailItem {
  name: string;
  quantity: number;
  totalIncl: number;
}

export function orderConfirmationEmail(params: {
  firstName: string;
  reference: string;
  invoiceNumber?: number | null;
  items: OrderEmailItem[];
  subtotalIncl?: number | null;
  promoDiscountIncl?: number | null;
  shippingIncl?: number | null;
  totalIncl: number;
  discount?: { code: string; amount: number } | null;
}) {
  const site = getSiteUrl();
  const { firstName, reference, invoiceNumber, items, subtotalIncl, promoDiscountIncl, shippingIncl, totalIncl, discount } = params;
  const name = firstName?.trim() || "cliente";

  const itemsHtml = items
    .map(
      (item) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
          <strong>${item.quantity}x</strong> ${escapeHtml(item.name)}
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;text-align:right;white-space:nowrap;">
          ${money(item.totalIncl)}
        </td>
      </tr>`
    )
    .join("");

  const html = renderEmailLayout({
    preheader: `Pedido ${reference} confirmado. ¡Gracias por comprar en Easy Shop!`,
    heading: `¡Gracias por tu compra, ${name}!`,
    intro:
      "Hemos recibido tu pago correctamente y ya estamos preparando tu pedido. Aquí tienes el resumen:",
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">
        <tr>
          <td style="padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;font-size:13px;color:#334155;">
            <strong>Referencia:</strong> ${escapeHtml(reference)}<br/>
            ${
              invoiceNumber
                ? `<strong>Factura:</strong> FA-${String(invoiceNumber).padStart(6, "0")}<br/>`
                : ""
            }
            <strong>Estado:</strong> Pago aceptado · En preparación
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">
        ${itemsHtml}
        ${
          subtotalIncl != null
            ? `<tr>
          <td style="padding:10px 0 4px;font-size:13px;color:#64748b;">Subtotal productos</td>
          <td style="padding:10px 0 4px;font-size:13px;color:#64748b;text-align:right;white-space:nowrap;">${money(subtotalIncl)}</td>
        </tr>`
            : ""
        }
        ${
          promoDiscountIncl && promoDiscountIncl > 0
            ? `<tr>
          <td style="padding:4px 0;font-size:13px;color:#047857;">Descuento en productos / promociones</td>
          <td style="padding:4px 0;font-size:13px;color:#047857;text-align:right;white-space:nowrap;">-${money(promoDiscountIncl)}</td>
        </tr>`
            : ""
        }
        ${
          discount && discount.amount > 0
            ? `<tr>
          <td style="padding:4px 0;font-size:13px;color:#047857;">Descuento (${escapeHtml(discount.code)})</td>
          <td style="padding:4px 0;font-size:13px;color:#047857;text-align:right;white-space:nowrap;">-${money(discount.amount)}</td>
        </tr>`
            : ""
        }
        ${
          shippingIncl != null
            ? `<tr>
          <td style="padding:4px 0;font-size:13px;color:#64748b;">Gastos de envío</td>
          <td style="padding:4px 0;font-size:13px;color:#64748b;text-align:right;white-space:nowrap;">${money(shippingIncl)}</td>
        </tr>`
            : ""
        }
        <tr>
          <td style="padding:14px 0 0;font-size:15px;font-weight:bold;color:#0f172a;">Total (IVA incl.)</td>
          <td style="padding:14px 0 0;font-size:18px;font-weight:bold;color:#ea580c;text-align:right;">${money(
            totalIncl
          )}</td>
        </tr>
      </table>
      <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#64748b;">
        Te avisaremos por email cuando tu pedido salga del almacén. Puedes consultar el estado de tu pedido o solicitar tu factura desde tu área privada.
      </p>`,
    ctaLabel: "Ver mi pedido →",
    ctaUrl: `${site}/mi-cuenta`,
    footerNote: `Confirmación del pedido ${reference}. Si no reconoces esta compra, contacta con nosotros.`,
  });

  const text = `¡Gracias por tu compra, ${name}!\n\nPedido: ${reference}\n${
    invoiceNumber ? `Factura: FA-${String(invoiceNumber).padStart(6, "0")}\n` : ""
  }${subtotalIncl != null ? `Subtotal productos: ${money(subtotalIncl)}\n` : ""}${
    discount && discount.amount > 0 ? `Descuento (${discount.code}): -${money(discount.amount)}\n` : ""
  }${shippingIncl != null ? `Gastos de envío: ${money(shippingIncl)}\n` : ""}Total: ${money(totalIncl)}\n\nVer pedido: ${site}/mi-cuenta\n`;

  return { subject: `Pedido ${reference} confirmado · Easy Shop`, html, text };
}

export function crmReplyEmail(params: {
  customerName: string;
  message: string;
  orderReference?: string | null;
}) {
  const site = getSiteUrl();
  const logoUrl = `${site}/legacy-media/logo/my-shop-logo.webp`;
  const name = params.customerName?.trim() || "cliente";
  const orderLine = params.orderReference
    ? `<p style="margin:0 0 18px;font-size:12px;color:#64748b;">En relación con tu pedido <strong>${escapeHtml(
        params.orderReference
      )}</strong>.</p>`
    : "";

  const html = renderEmailLayout({
    preheader: "Tenemos una respuesta para tu consulta en Easy Shop.",
    heading: "Tenemos respuesta a tu consulta 💬",
    intro: `Hola ${name}, te escribimos desde el equipo de atención al cliente de Easy Shop.`,
    bodyHtml: `
      ${orderLine}
      <div style="padding:18px;background-color:#faf5ff;border-left:4px solid #7c3aed;border-radius:12px;font-size:14px;line-height:1.7;color:#1e293b;white-space:pre-line;">${escapeHtml(
        params.message
      )}</div>
      <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#64748b;">
        Puedes responder a este correo o volver a contactar con nosotros desde la tienda.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;border-top:1px solid #e2e8f0;padding-top:16px;">
        <tr>
          <td style="width:120px;vertical-align:top;padding-right:14px;">
            <img src="${logoUrl}" alt="Easy Shop" height="36" style="height:36px;width:auto;display:block;background-color:#ffffff;" />
          </td>
          <td style="vertical-align:top;font-size:12px;line-height:1.5;color:#334155;">
            <strong style="color:#0f172a;font-size:13px;">Equipo de Atención al Cliente · Easy Shop</strong><br/>
            <span style="color:#64748b;">Tiendas MAX · <a href="mailto:info@example.com" style="color:#ea580c;text-decoration:none;">info@example.com</a> · <a href="${site}" style="color:#ea580c;text-decoration:none;">example.com</a></span><br/>
            <span style="font-size:10px;color:#94a3b8;">Atención al cliente: lunes a jueves de 8:00 a 14:00 h. Mensaje confidencial dirigido exclusivamente a su destinatario conforme al RGPD.</span>
          </td>
        </tr>
      </table>`,
    ctaLabel: "Ver Mi Cuenta →",
    ctaUrl: `${site}/mi-cuenta`,
    footerNote: "Respuesta enviada por el equipo de atención al cliente de Easy Shop.",
    allowUnsubscribe: true,
  });

  const text = `Hola ${name},\n\n${params.message}\n\n--\nEquipo de Atención al Cliente · Easy Shop (Tiendas MAX)\ninfo@example.com · ${site}\n\nMi Cuenta / Baja de comunicaciones: ${site}/mi-cuenta\n`;
  return { subject: "Respuesta a tu consulta · Easy Shop", html, text };
}

export function orderStatusEmail(params: {
  firstName: string;
  reference: string;
  stateName: string;
  shippingNumber?: string | null;
}) {
  const site = getSiteUrl();
  const name = params.firstName?.trim() || "cliente";
  const tracking = params.shippingNumber
    ? `<p style="margin:14px 0 0;font-size:14px;color:#1e293b;">Número de seguimiento: <strong>${escapeHtml(
        params.shippingNumber
      )}</strong></p>`
    : "";
  const html = renderEmailLayout({
    preheader: `Tu pedido ${params.reference} ahora está: ${params.stateName}.`,
    heading: "Tu pedido se ha actualizado 📦",
    intro: `Hola ${name}, el estado de tu pedido ${params.reference} ha cambiado.`,
    bodyHtml: `
      <div style="padding:18px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;font-weight:bold;">Nuevo estado</p>
        <p style="margin:6px 0 0;font-size:18px;font-weight:bold;color:#0f172a;">${escapeHtml(params.stateName)}</p>
        ${tracking}
      </div>`,
    ctaLabel: "Ver mi pedido →",
    ctaUrl: `${site}/mi-cuenta`,
  });
  const text = `Hola ${name},\n\nTu pedido ${params.reference} ahora está: ${params.stateName}.\n${
    params.shippingNumber ? `Número de seguimiento: ${params.shippingNumber}\n` : ""
  }\nMi Cuenta: ${site}/mi-cuenta\n`;
  return { subject: `Pedido ${params.reference}: ${params.stateName} · Easy Shop`, html, text };
}

export function refundEmail(params: {
  firstName: string;
  reference: string;
  amount: number;
  full: boolean;
  method: string;
  reason?: string | null;
}) {
  const site = getSiteUrl();
  const name = params.firstName?.trim() || "cliente";
  const html = renderEmailLayout({
    preheader: `Hemos reembolsado ${money(params.amount)} de tu pedido ${params.reference}.`,
    heading: params.full ? "Reembolso realizado 💸" : "Reembolso parcial realizado 💸",
    intro: `Hola ${name}, hemos emitido un reembolso de tu pedido ${params.reference}.`,
    bodyHtml: `
      <div style="padding:18px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;">
        <p style="margin:0;font-size:12px;color:#047857;text-transform:uppercase;letter-spacing:1px;font-weight:bold;">Importe reembolsado</p>
        <p style="margin:6px 0 0;font-size:22px;font-weight:bold;color:#064e3b;">${money(params.amount)}</p>
        <p style="margin:8px 0 0;font-size:13px;color:#065f46;">Se devolverá al mismo medio de pago (${escapeHtml(
          params.method
        )}). Puede tardar unos días en aparecer según tu banco.</p>
      </div>
      ${
        params.reason
          ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#475569;white-space:pre-line;">${escapeHtml(
              params.reason
            )}</p>`
          : ""
      }`,
    ctaLabel: "Ver Mi Cuenta →",
    ctaUrl: `${site}/mi-cuenta`,
  });
  const text = `Hola ${name},\n\nHemos reembolsado ${money(params.amount)} de tu pedido ${params.reference} (${params.method}).\n${
    params.reason ? `\n${params.reason}\n` : ""
  }\nMi Cuenta: ${site}/mi-cuenta\n`;
  return { subject: `Reembolso del pedido ${params.reference} · Easy Shop`, html, text };
}
