/**
 * Importa (o actualiza) los estados de pedido de PrestaShop con su configuración
 * y el texto de su plantilla de email (scripts/data/ps-mail-templates/*.txt).
 * No sobrescribe asunto/texto que ya se hayan editado en el admin salvo con --force.
 *   npx tsx scripts/import-order-states.ts [--force]
 */
import fs from "fs";
import path from "path";

const envPath = path.resolve(__dirname, "..", ".env");
for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i > 0) {
    const k = t.slice(0, i).trim();
    if (!process.env[k]) process.env[k] = t.slice(i + 1).trim().replace(/^"|"$/g, "");
  }
}
const FORCE = process.argv.includes("--force");

const EXTRA_LINES: Record<string, string> = {
  shipped: "Número de seguimiento: {shipping_number}",
};
const CASH_ON_DELIVERY = `Hola {firstname} {lastname},

¡Gracias por comprar en {shop_name}!

Hemos recibido su pedido con la referencia {order_name}. Lo pagará en efectivo al recibirlo: {total_paid}.

Puede revisar su pedido y descargar la factura desde su cuenta: {account_url}

Un saludo,
El equipo de {shop_name}`;
const DELIVERED = `Hola {firstname} {lastname},

Su pedido con la referencia {order_name} ya ha sido entregado. ¡Esperamos que lo disfrute!

Si tiene cualquier problema con su compra, responda a este correo y le ayudaremos.

Puede revisar su pedido y descargar la factura desde su cuenta: {account_url}

Un saludo,
El equipo de {shop_name}`;

(async () => {
  const { prisma } = await import("../src/lib/prisma");
  const { convertPrestaShopTemplate } = await import("../src/lib/order-templates");
  const url = new URL(`${(process.env.PRESTASHOP_WS_URL || "https://juguetesmax.com").replace(/\/$/, "")}/api/order_states`);
  url.searchParams.set("output_format", "JSON");
  url.searchParams.set("display", "full");
  url.searchParams.set("ws_key", process.env.PRESTASHOP_WS_KEY || "");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`order_states HTTP ${res.status}`);
  const rows = Object.values(await res.json())[0] as any[];
  const lang = (v: any) => (Array.isArray(v) ? String((v.find((x: any) => x.id === "2") ?? v[0])?.value ?? "") : String(v ?? ""));
  const dir = path.resolve(__dirname, "data", "ps-mail-templates");

  let created = 0, updated = 0;
  for (const [pos, r] of rows.entries()) {
    const legacyId = Number(r.id);
    const name = lang(r.name) || `Estado #${legacyId}`;
    const template = lang(r.template) || null;
    let body: string | null = null;
    if (template === "cashondelivery") body = CASH_ON_DELIVERY;
    else if (template && fs.existsSync(path.join(dir, `${template}.txt`))) {
      body = convertPrestaShopTemplate(fs.readFileSync(path.join(dir, `${template}.txt`), "utf-8"));
      if (EXTRA_LINES[template]) body = body.replace("\n\nPuede revisar", `\n\n${EXTRA_LINES[template]}\n\nPuede revisar`);
    } else if (legacyId === 5) body = DELIVERED;
    const deleted = r.deleted === "1";
    const oldGateway = /^Awaiting for|Stripe Partial Refund/i.test(name);
    const data = {
      name,
      color: r.color || "#3b82f6",
      template,
      paid: r.paid === "1",
      shipped: r.shipped === "1",
      delivered: r.delivery === "1" || legacyId === 5,
      hidden: r.hidden === "1" || deleted || oldGateway,
      position: pos,
    };
    const existing = await prisma.orderState.findUnique({ where: { legacyId } });
    const mailData = {
      sendEmail: r.send_email === "1" && Boolean(body),
      emailSubject: body ? `{shop_name}: ${name} – pedido {order_name}` : null,
      emailBody: body,
    };
    if (!existing) {
      await prisma.orderState.create({ data: { legacyId, ...data, ...mailData } });
      created++;
    } else {
      const keepMail = existing.emailBody && !FORCE;
      await prisma.orderState.update({ where: { id: existing.id }, data: { ...data, ...(keepMail ? {} : mailData) } });
      updated++;
    }
  }
  const all = await prisma.orderState.findMany({ orderBy: { position: "asc" } });
  console.log(`Estados: ${created} creados, ${updated} actualizados`);
  for (const s of all)
    console.log(`  ${String(s.legacyId).padStart(2)} ${s.name.padEnd(46).slice(0, 46)} ${s.sendEmail ? "✉️ " : "   "}${s.hidden ? "(oculto) " : ""}${s.paid ? "pagado " : ""}${s.shipped ? "enviado " : ""}${s.template || ""}`);
  await prisma.$disconnect();
})().catch((e) => {
  console.error("❌", e.message);
  process.exit(1);
});
