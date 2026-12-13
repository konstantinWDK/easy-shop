/** Plantillas de mensaje iniciales (solo si no hay ninguna). npx tsx scripts/seed-message-templates.ts */
import fs from "fs";
import path from "path";
for (const line of fs.readFileSync(path.resolve(__dirname, "..", ".env"), "utf-8").split("\n")) {
  const t = line.trim(); if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("="); if (i > 0) { const k = t.slice(0, i).trim(); if (!process.env[k]) process.env[k] = t.slice(i + 1).trim().replace(/^"|"$/g, ""); }
}
const SIGN = "\n\nUn saludo,\nEl equipo de {shop_name}";
const TEMPLATES = [
  { name: "Número de seguimiento", subject: "Seguimiento de tu pedido {order_name}", body: "Hola {firstname},\n\nTu pedido {order_name} ya está en camino. Puedes seguirlo con este número de seguimiento:\n\n{shipping_number}" + SIGN },
  { name: "Retraso en el envío", subject: "Tu pedido {order_name} se retrasa un poco", body: "Hola {firstname},\n\nTe escribimos para avisarte de que tu pedido {order_name} va a tardar unos días más de lo previsto. Sentimos las molestias; te avisaremos en cuanto salga del almacén." + SIGN },
  { name: "Producto agotado", subject: "Sobre tu pedido {order_name}", body: "Hola {firstname},\n\nLamentablemente uno de los productos de tu pedido {order_name} se ha agotado. Podemos enviarte el resto ahora y reembolsarte la diferencia, o esperar a la reposición. ¿Qué prefieres?" + SIGN },
  { name: "Pedir datos de envío", subject: "Necesitamos un dato de tu pedido {order_name}", body: "Hola {firstname},\n\nPara poder enviar tu pedido {order_name} necesitamos que nos confirmes la dirección de entrega completa y un teléfono de contacto. Puedes responder a este mismo correo." + SIGN },
  { name: "Devolución aceptada", subject: "Devolución del pedido {order_name}", body: "Hola {firstname},\n\nHemos aceptado la devolución de tu pedido {order_name}. En cuanto recibamos el producto procesaremos el reembolso de {total_paid} al mismo método de pago ({payment})." + SIGN },
];
(async () => {
  const { prisma } = await import("../src/lib/prisma");
  if (await prisma.messageTemplate.count()) { console.log("Ya hay plantillas, no se crean."); return prisma.$disconnect(); }
  for (const [i, t] of TEMPLATES.entries()) await prisma.messageTemplate.create({ data: { ...t, position: i } });
  console.log(`Creadas ${TEMPLATES.length} plantillas de mensaje`);
  await prisma.$disconnect();
})();
