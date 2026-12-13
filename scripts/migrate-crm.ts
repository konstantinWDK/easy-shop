import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { importCrmFromJson } from "./crm-importer";

const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  for (const line of lines) {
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

const prisma = new PrismaClient();

async function main() {
  const jsonPath = path.resolve(__dirname, "crm-dump-data.json");
  console.log("💬 Importando conversaciones de clientes (CRM) desde PrestaShop...");
  const result = await importCrmFromJson(prisma, jsonPath);
  console.log("=================================================================");
  console.log("✅ CRM importado correctamente");
  console.log(`   - Conversaciones: ${result.threads}`);
  console.log(`   - Mensajes:       ${result.messages}`);
  console.log("=================================================================");
}

main()
  .catch((err) => {
    console.error("❌ Error importando CRM:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
