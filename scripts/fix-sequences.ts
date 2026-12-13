import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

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

const prisma = new PrismaClient();

// Tablas con PK autoincremental en las que la migración inserta IDs explícitos.
const TABLES = [
  "Brand",
  "Category",
  "Product",
  "ProductImage",
  "AttributeGroup",
  "AttributeValue",
  "ProductVariant",
  "Feature",
  "FeatureValue",
  "Customer",
  "Address",
  "OrderState",
  "Order",
  "OrderItem",
  "Invoice",
  "Employee",
  "CustomerThread",
  "CustomerMessage",
];

async function main() {
  for (const table of TABLES) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`
    );
    console.log(`🔧 Secuencia sincronizada: ${table}`);
  }
  console.log("✅ Secuencias de PostgreSQL sincronizadas con los IDs migrados.");
}

main()
  .catch((err) => {
    console.error("❌ Error sincronizando secuencias:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
