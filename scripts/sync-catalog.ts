/**
 * Sincroniza el catálogo de PrestaShop (tienda en vivo) -> juguetesmax-v2:
 * precios, precio de las combinaciones, stock, activo/en oferta/disponible y cupones (cart_rules).
 *
 * IMPORTANTE (IVA): la v2 guarda `price` SIN IVA y muestra/cobra price × (1 + IVA).
 * En PrestaShop el IVA está desactivado (PS_TAX = 0) y el precio guardado ya es el PVP final,
 * así que aquí se convierte: price_v2 = price_PS / (1 + IVA). El cliente paga lo mismo que hoy.
 *
 * Uso:
 *   npm run sync:catalog -- --dry-run   # muestra diferencias sin escribir
 *   npm run sync:catalog                # aplica
 */
import fs from "fs";
import path from "path";
import { PrismaClient, Prisma } from "@prisma/client";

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

const DRY = process.argv.includes("--dry-run");
const WS_URL = (process.env.PRESTASHOP_WS_URL || "https://juguetesmax.com").replace(/\/+$/, "");
const WS_KEY = process.env.PRESTASHOP_WS_KEY || "";
const prisma = new PrismaClient();

type Row = Record<string, any>;

async function ws(resource: string, params: Record<string, string>): Promise<Row[]> {
  const url = new URL(`${WS_URL}/api/${resource}`);
  url.searchParams.set("output_format", "JSON");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers = { Authorization: "Basic " + Buffer.from(`${WS_KEY}:`).toString("base64") };
  let res = await fetch(url, { headers });
  if (res.status === 401) {
    url.searchParams.set("ws_key", WS_KEY);
    res = await fetch(url);
  }
  if (!res.ok) throw new Error(`Webservice ${resource} -> HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  const json = text.trim() ? JSON.parse(text) : [];
  if (Array.isArray(json)) return [];
  const list = json[resource] ?? Object.values(json)[0];
  return Array.isArray(list) ? list : list ? [list] : [];
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const differs = (a: number, b: number) => Math.abs(a - b) > 0.000001;
const fmtNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");

async function applyInChunks(ops: Prisma.PrismaPromise<unknown>[]) {
  for (let i = 0; i < ops.length; i += 200) await prisma.$transaction(ops.slice(i, i + 200));
}

async function main() {
  if (!WS_KEY) throw new Error("Falta PRESTASHOP_WS_KEY en .env");
  console.log(`🧸 Sincronizando catálogo desde ${WS_URL}${DRY ? " (DRY-RUN)" : ""}`);

  const config = await ws("configurations", { display: "[name,value]", "filter[name]": "[PS_TAX]" });
  const psTaxEnabled = config.find((c) => c.name === "PS_TAX")?.value === "1";
  console.log(`   PS_TAX=${psTaxEnabled ? "1 (precios sin IVA)" : "0 (precios finales con IVA incluido → se divide por 1+IVA)"}`);

  // 1. Productos
  const psProducts = await ws("products", {
    display: "[id,price,active,on_sale,available_for_order,minimal_quantity]",
  });
  const v2Products = await prisma.product.findMany({
    where: { legacyId: { not: null } },
    select: { id: true, legacyId: true, price: true, taxRate: true, active: true, onSale: true, availableForOrder: true, minimalQuantity: true, stock: true },
  });
  const byLegacy = new Map(v2Products.map((p) => [p.legacyId!, p]));
  const taxByProduct = new Map<number, number>();
  const productOps: Prisma.PrismaPromise<unknown>[] = [];
  const examples: string[] = [];
  let priceChanges = 0;
  let flagChanges = 0;

  for (const p of psProducts) {
    const v = byLegacy.get(Number(p.id));
    if (!v) continue;
    const tax = Number(v.taxRate ?? 21);
    taxByProduct.set(Number(p.id), tax);
    const psPrice = Number(p.price);
    const target = round6(psTaxEnabled ? psPrice : psPrice / (1 + tax / 100));
    const data: Prisma.ProductUpdateInput = {};
    if (differs(Number(v.price), target)) {
      data.price = target;
      priceChanges++;
      if (examples.length < 5)
        examples.push(`#${p.id}: PVP PS ${psPrice.toFixed(2)} € → v2 ${(Number(v.price) * (1 + tax / 100)).toFixed(2)} € ahora, ${(target * (1 + tax / 100)).toFixed(2)} € después`);
    }
    const active = p.active === "1";
    const onSale = p.on_sale === "1";
    const available = p.available_for_order === "1";
    const minQty = Math.max(1, Number(p.minimal_quantity) || 1);
    if (active !== v.active) data.active = active;
    if (onSale !== v.onSale) data.onSale = onSale;
    if (available !== v.availableForOrder) data.availableForOrder = available;
    if (minQty !== v.minimalQuantity) data.minimalQuantity = minQty;
    if (Object.keys(data).length > (data.price !== undefined ? 1 : 0)) flagChanges++;
    if (Object.keys(data).length) productOps.push(prisma.product.update({ where: { id: v.id }, data }));
  }
  const missingProducts = psProducts.filter((p) => !byLegacy.has(Number(p.id)));
  console.log(`   Productos: ${priceChanges} precios a corregir, ${flagChanges} con activo/oferta/disponibilidad distinto, ${missingProducts.length} no existen en la v2`);
  for (const e of examples) console.log(`     · ${e}`);
  if (missingProducts.length) console.log(`     ⚠️  Productos nuevos en PS sin importar: ${missingProducts.map((p) => p.id).join(", ")}`);

  // 2. Combinaciones (impacto en precio)
  const psCombos = await ws("combinations", { display: "[id,id_product,price]" });
  const v2Variants = await prisma.productVariant.findMany({
    where: { legacyId: { not: null } },
    select: { id: true, legacyId: true, priceImpact: true, stock: true, product: { select: { legacyId: true, taxRate: true } } },
  });
  const varByLegacy = new Map(v2Variants.map((v) => [v.legacyId!, v]));
  const variantOps: Prisma.PrismaPromise<unknown>[] = [];
  let impactChanges = 0;
  for (const c of psCombos) {
    const v = varByLegacy.get(Number(c.id));
    if (!v) continue;
    const tax = Number(v.product.taxRate ?? 21);
    const target = round6(psTaxEnabled ? Number(c.price) : Number(c.price) / (1 + tax / 100));
    if (differs(Number(v.priceImpact), target)) {
      impactChanges++;
      variantOps.push(prisma.productVariant.update({ where: { id: v.id }, data: { priceImpact: target } }));
    }
  }
  const orphanCombos = psCombos.filter((c) => !varByLegacy.has(Number(c.id)));
  console.log(
    `   Combinaciones: ${impactChanges} impactos de precio a corregir, ${orphanCombos.length} sin importar` +
      (orphanCombos.length && orphanCombos.every((c) => c.id_product === "0") ? " (huérfanas en PS, sin producto: se ignoran)" : "")
  );

  // 3. Stock
  const stock = await ws("stock_availables", { display: "[id_product,id_product_attribute,quantity]" });
  const stockOps: Prisma.PrismaPromise<unknown>[] = [];
  let stockProd = 0;
  let stockVar = 0;
  for (const s of stock) {
    const qty = Number(s.quantity) || 0;
    if (s.id_product_attribute === "0") {
      const v = byLegacy.get(Number(s.id_product));
      if (v && v.stock !== qty) {
        stockProd++;
        stockOps.push(prisma.product.update({ where: { id: v.id }, data: { stock: qty } }));
      }
    } else {
      const v = varByLegacy.get(Number(s.id_product_attribute));
      if (v && v.stock !== qty) {
        stockVar++;
        stockOps.push(prisma.productVariant.update({ where: { id: v.id }, data: { stock: qty } }));
      }
    }
  }
  console.log(`   Stock: ${stockProd} productos y ${stockVar} variantes a actualizar`);

  // 4. Rebajas activas en PS (la v2 aún no tiene precios específicos)
  const now = fmtNow();
  const sp = await ws("specific_prices", { display: "[id,id_product,from,to,reduction,reduction_type]" });
  const activeSp = sp.filter(
    (s) => (s.from.startsWith("0000") || s.from <= now) && (s.to.startsWith("0000") || s.to >= now)
  );
  if (activeSp.length)
    console.log(`   ⚠️  Hay ${activeSp.length} rebajas activas en PrestaShop que la v2 todavía NO aplica (productos: ${[...new Set(activeSp.map((s) => s.id_product))].slice(0, 15).join(", ")}…)`);
  else console.log("   Rebajas: ninguna activa en PrestaShop ✓");

  // 5. Cupones con código (cart_rules). Sin código eran promociones automáticas, ya caducadas.
  const rules = await ws("cart_rules", { display: "full" });
  const coded = rules.filter((r) => String(r.code || "").trim());
  const unsupported = coded.filter(
    (r) =>
      r.product_restriction === "1" || r.carrier_restriction === "1" || r.country_restriction === "1" ||
      r.group_restriction === "1" || r.gift_product !== "0" || (r.reduction_product && r.reduction_product !== "0")
  );
  const ruleOps: Prisma.PrismaPromise<unknown>[] = [];
  const customersByLegacy = new Map(
    (await prisma.customer.findMany({
      where: { legacyId: { in: coded.map((r) => Number(r.id_customer)).filter(Boolean) } },
      select: { id: true, legacyId: true },
    })).map((c) => [c.legacyId!, c.id])
  );
  for (const r of coded) {
    const code = String(r.code).trim().toUpperCase();
    const name = Array.isArray(r.name) ? String(r.name.find((n: any) => n.id === "2")?.value ?? r.name[0]?.value ?? code) : String(r.name || code);
    const date = (v: string) => (!v || v.startsWith("0000") ? null : new Date(v.replace(" ", "T")));
    const isUnsupported = unsupported.includes(r);
    const amount = Number(r.reduction_amount) || 0;
    const data = {
      name,
      code,
      description: Array.isArray(r.description) ? null : r.description ? String(r.description) : null,
      reductionPercent: Number(r.reduction_percent) || 0,
      // Con PS_TAX=0 el importe ya es lo que se descuenta del total; con IVA activo y "sin IVA", se le suma.
      reductionAmount: psTaxEnabled && r.reduction_tax === "0" ? round6(amount * 1.21) : amount,
      minimumAmount: Number(r.minimum_amount) || 0,
      quantity: Math.max(0, Number(r.quantity) || 0),
      quantityPerUser: Math.max(0, Number(r.quantity_per_user) || 0),
      customerId: Number(r.id_customer) ? customersByLegacy.get(Number(r.id_customer)) ?? null : null,
      startsAt: date(r.date_from),
      endsAt: date(r.date_to),
      // Las condiciones que la v2 no sabe aplicar (por producto, transportista…) se importan desactivadas.
      active: r.active === "1" && !isUnsupported,
    };
    ruleOps.push(
      prisma.cartRule.upsert({ where: { legacyId: Number(r.id) }, update: data, create: { legacyId: Number(r.id), ...data } })
    );
  }
  const nowD = new Date();
  const usable = coded.filter(
    (r) => r.active === "1" && Number(r.quantity) > 0 && (r.date_to.startsWith("0000") || new Date(r.date_to.replace(" ", "T")) > nowD) && !unsupported.includes(r)
  );
  console.log(
    `   Cupones: ${coded.length} con código, ${usable.length} usables hoy (${usable.map((r) => r.code).join(", ") || "-"})` +
      (unsupported.length ? ` · ${unsupported.length} con condiciones no soportadas (se importan desactivados: ${unsupported.map((r) => r.code).join(", ")})` : "")
  );

  if (DRY) {
    console.log("\n(dry-run: no se ha escrito nada)");
    return;
  }
  await applyInChunks([...productOps, ...variantOps, ...stockOps, ...ruleOps]);
  console.log(`\n✅ Aplicado: ${productOps.length} productos, ${variantOps.length} variantes, ${stockOps.length} stocks`);
}

main()
  .catch((e) => {
    console.error("❌", e.message || e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
