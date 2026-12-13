import fs from "fs";
import path from "path";
import { sendMail } from "../src/lib/mailer";
import {
  welcomeEmail,
  orderConfirmationEmail,
  crmReplyEmail,
} from "../src/lib/email-templates";

const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^"|"$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const to = process.argv[2] || "cliente.demo@juguetesmax.local";

async function main() {
  const welcome = welcomeEmail("María", to);
  const order = orderConfirmationEmail({
    firstName: "María",
    reference: "JMDEMO123",
    invoiceNumber: 1288,
    items: [
      { name: "Figura de Acción Spider-Man Multiverso", quantity: 1, totalIncl: 24.95 },
      { name: "Peluche Reversible Pulpo Kawaii", quantity: 2, totalIncl: 31.9 },
    ],
    totalIncl: 56.85,
  });
  const reply = crmReplyEmail({
    customerName: "María",
    message:
      "Hola María,\n\nTu pedido JMDEMO123 ya está en preparación y saldrá mañana del almacén. Te enviaremos el número de seguimiento en cuanto esté disponible.\n\n¡Gracias por confiar en Juguetes MAX!",
    orderReference: "JMDEMO123",
  });

  for (const mail of [
    { label: "Bienvenida", ...welcome },
    { label: "Confirmación de pedido", ...order },
    { label: "Respuesta CRM", ...reply },
  ]) {
    const result = await sendMail({
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    console.log(`${mail.label}: ${result.ok ? "enviado ✓" : result.skipped ? "omitido (SMTP)" : `error: ${result.error}`}`);
  }
  console.log(`Revisa la bandeja en http://localhost:1080 (destinatario: ${to})`);
}

main();
