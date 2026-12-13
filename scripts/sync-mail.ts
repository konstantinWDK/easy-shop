/**
 * Importa al CRM los correos de clientes del buzón info@ (descarta spam y publicidad).
 *   npm run sync:mail -- --dry-run        # muestra qué importaría
 *   npm run sync:mail -- --days=365       # revisa los últimos 365 días
 *   npm run sync:mail                     # incremental desde el último importado
 */
import fs from "fs";
import path from "path";

const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) {
      const k = t.slice(0, i).trim();
      if (!process.env[k]) process.env[k] = t.slice(i + 1).trim().replace(/^"|"$/g, "");
    }
  }
}

const args = process.argv.slice(2);
const days = args.find((a) => a.startsWith("--days="))?.split("=")[1];

(async () => {
  const { importInbox } = await import("../src/lib/mail-inbox");
  const { prisma } = await import("../src/lib/prisma");
  const r = await importInbox({
    sinceDays: days ? Number(days) : undefined,
    dryRun: args.includes("--dry-run"),
    log: (s) => console.log(s),
  });
  console.log(`\n📬 Revisados ${r.scanned} · importados ${r.imported} · conversaciones nuevas ${r.newThreads}`);
  console.log("   Descartados:", Object.entries(r.skipped).map(([k, v]) => `${k}: ${v}`).join(" · ") || "-");
  if (r.errors.length) console.log("   Errores:", r.errors.slice(0, 10).join("\n   "));
  await prisma.$disconnect();
})().catch((e) => {
  console.error("❌", e.message || e);
  process.exit(1);
});
