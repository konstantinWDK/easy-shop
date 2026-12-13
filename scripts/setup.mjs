#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env");
const EXAMPLE_PATH = path.join(ROOT, ".env.example");

function randomHex(bytes) {
  return crypto.randomBytes(bytes).toString("hex");
}

function setEnvValue(lines, key, value) {
  const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const idx = lines.findIndex((l) => l.startsWith(`${key}=`) || l.startsWith(`# ${key}=`));
  const line = `${key}="${escaped}"`;
  if (idx >= 0) {
    lines[idx] = line;
  } else {
    lines.push(line);
  }
}

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    console.log("\n=== Easy Shop · Asistente de Instalación ===\n");

    if (fs.existsSync(ENV_PATH)) {
      const overwrite = (await rl.question("Ya existe un archivo .env. ¿Sobrescribirlo? (s/N): ")).trim().toLowerCase();
      if (overwrite !== "s" && overwrite !== "y" && overwrite !== "si") {
        console.log("Instalación cancelada. Tu .env actual no ha sido modificado.");
        return;
      }
    }

    const storeName = (await rl.question("Nombre de la tienda [Easy Shop]: ")).trim() || "Easy Shop";
    const siteUrlRaw = (await rl.question("URL pública (ej. https://tutienda.com) [http://localhost:3000]: ")).trim() || "http://localhost:3000";
    const siteUrl = siteUrlRaw.replace(/\/+$/, "");

    const suggestedAdminPath = `/panel-${randomHex(3)}`;
    let adminPath = (await rl.question(`Ruta del panel admin [${suggestedAdminPath}]: `)).trim() || suggestedAdminPath;
    if (!adminPath.startsWith("/")) adminPath = `/${adminPath}`;
    adminPath = adminPath.replace(/\/+$/, "");

    const dbUrl =
      (await rl.question("DATABASE_URL PostgreSQL [postgresql://postgres:postgres@localhost:5432/easyshop?schema=public]: ")).trim() ||
      "postgresql://postgres:postgres@localhost:5432/easyshop?schema=public";

    const contactEmail = (await rl.question("Email de contacto [info@example.com]: ")).trim() || "info@example.com";
    const initialPass = (await rl.question("ADMIN_INITIAL_PASSWORD (dejar vacío para generar aleatoria): ")).trim() || randomHex(8);

    const template = fs.existsSync(EXAMPLE_PATH) ? fs.readFileSync(EXAMPLE_PATH, "utf-8") : "";
    const lines = template ? template.split(/\r?\n/) : [];

    setEnvValue(lines, "DATABASE_URL", dbUrl);
    setEnvValue(lines, "JWT_SECRET_KEY", randomHex(32));
    setEnvValue(lines, "CSRF_SECRET_KEY", randomHex(32));
    setEnvValue(lines, "SECRETS_ENCRYPTION_KEY", randomHex(16));
    setEnvValue(lines, "ADMIN_INITIAL_PASSWORD", initialPass);
    setEnvValue(lines, "NEXT_PUBLIC_SITE_URL", siteUrl);
    setEnvValue(lines, "NEXT_PUBLIC_STORE_NAME", storeName);
    setEnvValue(lines, "NEXT_PUBLIC_ADMIN_PATH", adminPath);
    setEnvValue(lines, "CONTACT_EMAIL", contactEmail);

    fs.writeFileSync(ENV_PATH, lines.join("\n") + "\n", { mode: 0o600 });
    console.log(`\n[OK] Archivo .env generado en ${ENV_PATH}`);

    const pushDb = (await rl.question("¿Sincronizar esquema en PostgreSQL ahora (npx prisma db push)? (s/N): ")).trim().toLowerCase();
    if (pushDb === "s" || pushDb === "y" || pushDb === "si") {
      try {
        execSync("npx prisma db push", { stdio: "inherit", cwd: ROOT });
      } catch {
        console.warn("[AVISO] No se pudo ejecutar 'npx prisma db push'. Revisa que PostgreSQL esté encendido y ejecuta luego: npx prisma db push");
      }
    }

    console.log("\n=== Resumen de tu instalación ===");
    console.log(`Tienda:            ${siteUrl}`);
    console.log(`Asistente web:     ${siteUrl}/setup`);
    console.log(`Panel Admin:       ${siteUrl}${adminPath}`);
    console.log("\nSiguiente paso:");
    console.log("  1. Arranca la app: npm run build && npm run start (o docker compose up -d --build)");
    console.log(`  2. Abre ${siteUrl}/setup para crear tu primer usuario administrador.\n`);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Error en el asistente:", err);
  process.exit(1);
});
