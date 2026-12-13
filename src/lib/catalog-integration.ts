import crypto from "node:crypto";
import dns from "node:dns/promises";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";
import { ensurePokemonIcon } from "@/lib/pokemon-icons";
import { resolveColorHex } from "@/lib/color-names";

/**
 * API de integración de catálogo (máquina → máquina) para la app local de agentes.
 *
 * Seguridad:
 *  - Sin clave válida la API es invisible: responde 404 a todo (no confirma que exista ni por qué falla).
 *  - `Authorization: Bearer <CATALOG_API_KEY>` (≥ 32 caracteres) comparada en tiempo constante. Sin clave → desactivada.
 *  - 10 claves erróneas desde una IP → bloqueo de 1 h (y aviso en el log).
 *  - Opcional: CATALOG_API_ALLOWED_IPS="1.2.3.4,10.0.0.0/8" y/o CATALOG_API_ALLOWED_HOSTS="casa.duckdns.org"
 *    (se resuelve cada 5 min; útil con IP dinámica).
 *  - La API solo puede modificar productos que creó ella (supplierReference = API_PRODUCT_MARK).
 *  - Todas las escrituras quedan en el log de auditoría (JSON en stdout).
 */
export const API_PRODUCT_MARK = "agentes-ia";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

/** Respuesta JSON de la API con cabeceras seguras. */
export function apiJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** 404 genérico: lo que ve cualquiera sin clave (igual que una ruta inexistente). */
export function hidden(): NextResponse {
  return new NextResponse(null, { status: 404, headers: NO_STORE });
}

/** Para métodos no usados: 404 en vez de 405 (no revela que la ruta existe). */
export async function hiddenHandler(): Promise<NextResponse> {
  return hidden();
}

export function audit(req: NextRequest, action: string, detail: Record<string, unknown> = {}) {
  console.info(JSON.stringify({ audit: "catalog-api", ts: new Date().toISOString(), ip: clientIp(req.headers), action, ...detail }));
}

const failures = new Map<string, { n: number; until: number }>();
const hostCache = { at: 0, ips: new Set<string>() };

async function allowedByHosts(ip: string): Promise<boolean | null> {
  const hosts = (process.env.CATALOG_API_ALLOWED_HOSTS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (hosts.length === 0) return null; // no configurado
  if (Date.now() - hostCache.at > 5 * 60_000) {
    const ips = new Set<string>();
    for (const h of hosts) {
      try {
        for (const a of await dns.lookup(h, { all: true })) ips.add(a.address);
      } catch {
        /* DNS caído: se mantiene la lista anterior */
      }
    }
    if (ips.size > 0) Object.assign(hostCache, { at: Date.now(), ips });
  }
  return hostCache.ips.has(ip.replace(/^::ffff:/, ""));
}

/**
 * scope "write" (por defecto) → CATALOG_API_KEY. scope "read" → CATALOG_READ_KEY (clave aparte, SOLO lectura:
 * no sirve para crear/modificar y la de escritura no sirve para leer la sincronización).
 */
export async function requireCatalogApi(req: NextRequest, bucket: string, limit = 60, scope: "write" | "read" = "write"): Promise<NextResponse | null> {
  const ip = clientIp(req.headers);
  const now = Date.now();

  const f = failures.get(ip);
  if (f && f.n >= 10 && f.until > now) return hidden();

  const expected = (scope === "read" ? process.env.CATALOG_READ_KEY : process.env.CATALOG_API_KEY) || "";
  if (scope === "read" && expected === process.env.CATALOG_API_KEY) return hidden(); // nunca la misma clave
  if (expected.length < 32) return hidden();

  // Restricción de origen (IPs fijas y/o hostnames tipo DuckDNS)
  const allowedIps = (process.env.CATALOG_API_ALLOWED_IPS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const byHosts = await allowedByHosts(ip);
  if (allowedIps.length > 0 || byHosts !== null) {
    const okIp = allowedIps.some((cidr) => ipInCidr(ip, cidr));
    if (!okIp && byHosts !== true) {
      audit(req, "denied-origin");
      return hidden();
    }
  }

  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = crypto.createHash("sha256").update(token).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!token || !crypto.timingSafeEqual(a, b)) {
    if (token) {
      const cur = f && f.until > now ? f : { n: 0, until: now + 60 * 60_000 };
      cur.n += 1;
      failures.set(ip, cur);
      if (cur.n === 10) console.warn(JSON.stringify({ audit: "catalog-api", ts: new Date().toISOString(), ip, action: "blocked-bad-key" }));
    }
    return hidden();
  }
  failures.delete(ip);

  if (!checkRateLimit(`catalog-api:${bucket}:${ip}`, limit, 60_000)) {
    return apiJson({ error: "Demasiadas solicitudes." }, 429);
  }
  return null;
}

/** ¿Este producto lo creó la API? (solo esos se pueden modificar desde aquí) */
export async function ownedByApi(productId: number): Promise<{ id: number; slug: string } | null> {
  const p = await prisma.product.findUnique({ where: { id: productId }, select: { id: true, slug: true, supplierReference: true } });
  if (!p) return null;
  if (p.supplierReference !== API_PRODUCT_MARK && process.env.CATALOG_API_ALLOW_ANY_PRODUCT !== "true") return null;
  return { id: p.id, slug: p.slug };
}

function ipInCidr(ip: string, cidr: string): boolean {
  const clean = ip.replace(/^::ffff:/, "");
  if (!cidr.includes("/")) return clean === cidr;
  const [range, bitsStr] = cidr.split("/");
  const bits = Number(bitsStr);
  const toInt = (v: string) => v.split(".").reduce((acc, o) => (acc << 8) + (Number(o) & 255), 0) >>> 0;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(clean) || !/^\d+\.\d+\.\d+\.\d+$/.test(range)) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (toInt(clean) & mask) === (toInt(range) & mask);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

export async function uniqueProductSlug(base: string, excludeId?: number): Promise<string> {
  const root = slugify(base) || "producto";
  let candidate = root;
  for (let i = 2; i < 50; i++) {
    const hit = await prisma.product.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!hit || hit.id === excludeId) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

/** Igual que el editor del admin: cada personaje es un valor del grupo «Personaje» asociado vía variante. */
export async function syncCharacters(productId: number, names: string[], stock: number, sku?: string | null) {
  if (names.length === 0) return;
  let group = await prisma.attributeGroup.findFirst({
    where: { OR: [{ legacyId: 5 }, { name: { equals: "Personaje", mode: "insensitive" } }] },
  });
  if (!group) {
    group = await prisma.attributeGroup.create({
      data: { legacyId: 5, name: "Personaje", publicName: "Personaje", position: 1 },
    });
  }
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    let value = await prisma.attributeValue.findFirst({
      where: { groupId: group.id, name: { equals: name, mode: "insensitive" } },
    });
    if (!value) {
      value = await prisma.attributeValue.create({ data: { groupId: group.id, name, position: 0 } });
    }
    await ensurePokemonIcon(prisma, value.id, value.name, group.name).catch(() => null);
    const exists = await prisma.productVariant.findFirst({
      where: { productId, attributes: { some: { attributeValueId: value.id } } },
      select: { id: true },
    });
    if (exists) continue;
    const variant = await prisma.productVariant.create({
      data: {
        productId,
        sku: sku ? `${sku}-${name.slice(0, 6).toUpperCase()}` : null,
        priceImpact: 0,
        stock: Math.max(1, stock),
        isDefault: false,
      },
    });
    await prisma.productVariantAttribute.create({
      data: { variantId: variant.id, attributeValueId: value.id },
    });
  }
}

const isCharacterGroup = (g: { legacyId: number | null; name: string }) => g.legacyId === 5 || /^personaje$/i.test(g.name);

async function attributeValueFor(group: string, value: string) {
  let g = await prisma.attributeGroup.findFirst({
    where: { OR: [{ name: { equals: group, mode: "insensitive" } }, { publicName: { equals: group, mode: "insensitive" } }] },
  });
  if (!g) g = await prisma.attributeGroup.create({ data: { name: group, publicName: group, position: 100 } });
  let v = await prisma.attributeValue.findFirst({ where: { groupId: g.id, name: { equals: value, mode: "insensitive" } } });
  const autoHex = /color/i.test(g.name) ? resolveColorHex(value) : null;
  if (!v) {
    v = await prisma.attributeValue.create({ data: { groupId: g.id, name: value, color: autoHex, position: 100 } });
  } else if (autoHex && !v.color) {
    v = await prisma.attributeValue.update({ where: { id: v.id }, data: { color: autoHex } });
  }
  await ensurePokemonIcon(prisma, v.id, v.name, g.name).catch(() => null);
  return { groupId: g.id, valueId: v.id };
}

/**
 * Sustituye las combinaciones del producto por las enviadas (se reutiliza la que tenga los mismos atributos).
 * Las que sobran se borran, salvo las que ya están en algún pedido (se dejan con stock 0).
 * Stock del producto = suma de sus combinaciones (como el editor del admin).
 */
export async function syncCombinations(productId: number, combos: CombinationPayload[], taxRate: number) {
  const rate = 1 + (Number.isFinite(taxRate) ? taxRate : 21) / 100;
  const existing = await prisma.productVariant.findMany({
    where: { productId },
    select: {
      id: true,
      _count: { select: { orderItems: true } },
      attributes: { select: { attributeValueId: true, attributeValue: { select: { group: { select: { legacyId: true, name: true } } } } } },
    },
  });
  const keyOf = (ids: number[]) => [...ids].sort((a, b) => a - b).join(",");
  const byKey = new Map(existing.map((v) => [keyOf(v.attributes.map((a) => a.attributeValueId)), v]));
  const kept = new Set<number>();
  const seen = new Set<string>();
  const hasDefault = combos.some((c) => c.isDefault);
  for (const [i, c] of combos.entries()) {
    const vals: { groupId: number; valueId: number }[] = [];
    for (const a of c.attributes) {
      const v = await attributeValueFor(a.group, a.value);
      if (!vals.some((x) => x.groupId === v.groupId)) vals.push(v); // un valor por grupo
    }
    const key = keyOf(vals.map((v) => v.valueId));
    if (seen.has(key)) continue; // combinación repetida
    seen.add(key);
    const data = {
      priceImpact: Math.round((c.priceImpactIncl / rate) * 1e6) / 1e6,
      wholesalePrice: c.wholesalePrice ?? 0,
      stock: c.stock,
      sku: c.sku || null,
      isDefault: hasDefault ? Boolean(c.isDefault) : i === 0,
    };
    const prev = byKey.get(key);
    if (prev) {
      await prisma.productVariant.update({ where: { id: prev.id }, data });
      kept.add(prev.id);
    } else {
      const v = await prisma.productVariant.create({ data: { productId, ...data } });
      await prisma.productVariantAttribute.createMany({ data: vals.map((x) => ({ variantId: v.id, attributeValueId: x.valueId })) });
      kept.add(v.id);
    }
  }
  for (const v of existing) {
    if (kept.has(v.id)) continue;
    const characterOnly = v.attributes.length > 0 && v.attributes.every((a) => isCharacterGroup(a.attributeValue.group));
    // Con combinaciones vacías solo se quitan las combinaciones «reales»; los personajes se quedan
    if (combos.length === 0 && characterOnly) continue;
    if (v._count.orderItems > 0) await prisma.productVariant.update({ where: { id: v.id }, data: { stock: 0, isDefault: false } });
    else await prisma.productVariant.delete({ where: { id: v.id } });
  }
  const agg = await prisma.productVariant.aggregate({ where: { productId }, _sum: { stock: true }, _count: { _all: true } });
  if (agg._count._all > 0) await prisma.product.update({ where: { id: productId }, data: { stock: agg._sum.stock || 0 } });
  return kept.size;
}

/** Combinaciones si vienen; si no, personajes como siempre. */
export async function syncVariants(productId: number, d: { combinations?: CombinationPayload[]; characterNames: string[]; stock: number; sku?: string; taxRate?: number }) {
  if (d.combinations) await syncCombinations(productId, d.combinations, d.taxRate ?? 21);
  if (!d.combinations?.length) await syncCharacters(productId, d.characterNames, d.stock, d.sku);
}

export async function syncFeatures(productId: number, features: { name: string; value: string }[]) {
  for (const f of features) {
    const name = f.name.trim();
    const val = f.value.trim();
    if (!name || !val) continue;
    let feature = await prisma.feature.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (!feature) feature = await prisma.feature.create({ data: { name } });
    let fv = await prisma.featureValue.findFirst({
      where: { featureId: feature.id, value: { equals: val, mode: "insensitive" } },
    });
    if (!fv) fv = await prisma.featureValue.create({ data: { featureId: feature.id, value: val } });
    // Una característica = un valor por producto
    await prisma.productFeature.deleteMany({ where: { productId, featureId: feature.id } });
    await prisma.productFeature.create({
      data: { productId, featureId: feature.id, featureValueId: fv.id },
    });
  }
}

export async function syncCategories(productId: number, categoryIds: number[]) {
  const valid = await prisma.category.findMany({
    where: { id: { in: categoryIds } },
    select: { id: true },
  });
  await prisma.productCategory.deleteMany({ where: { productId } });
  if (valid.length > 0) {
    await prisma.productCategory.createMany({
      data: valid.map((c, i) => ({ productId, categoryId: c.id, position: i })),
      skipDuplicates: true,
    });
  }
  return valid.map((c) => c.id);
}

export const CombinationSchema = z.object({
  /** Atributos de la combinación por nombre: [{group:"Color", value:"Rojo"}, {group:"Tamaño", value:"20 cm"}] */
  attributes: z
    .array(z.object({ group: z.string().trim().min(1).max(64), value: z.string().trim().min(1).max(100) }))
    .min(1)
    .max(4),
  /** Suplemento sobre el PVP del producto, IVA incluido (como en el editor del admin). */
  priceImpactIncl: z.number().min(-10000).max(10000).default(0),
  wholesalePrice: z.number().nonnegative().max(100000).optional(),
  stock: z.number().int().min(0).max(100000).default(0),
  sku: z.string().trim().max(64).optional(),
  isDefault: z.boolean().optional(),
});
export type CombinationPayload = z.infer<typeof CombinationSchema>;

export const ProductPayloadSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().max(200).optional(),
  sku: z.string().trim().max(64).optional(),
  ean13: z.string().trim().max(13).optional(),
  price: z.number().nonnegative().max(100000),
  wholesalePrice: z.number().nonnegative().max(100000).optional(),
  taxRate: z.number().min(0).max(50).optional(),
  stock: z.number().int().min(0).max(100000).default(0),
  weight: z.number().nonnegative().max(1000).optional(),
  active: z.boolean().default(false),
  shortDescription: z.string().max(5000).optional(),
  description: z.string().max(30000).optional(),
  metaTitle: z.string().max(255).optional(),
  metaDescription: z.string().max(500).optional(),
  defaultCategoryId: z.number().int().positive().optional(),
  categoryIds: z.array(z.number().int().positive()).max(20).default([]),
  brandName: z.string().trim().max(120).optional(),
  characterNames: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  features: z.array(z.object({ name: z.string().max(120), value: z.string().max(255) })).max(40).default([]),
  /** Página del proveedor (solo https; se guarda limpia, sin parámetros de seguimiento). Solo se ve en el admin. */
  sourceUrl: z.string().trim().max(500).url().refine((u) => u.startsWith("https://"), "Solo https").optional(),
  /** Combinaciones con precio propio (como PrestaShop). Si se envía, sustituye a las combinaciones del producto. */
  combinations: z.array(CombinationSchema).max(60).optional(),
});

export const CategoryPayloadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  parentId: z.number().int().positive(),
  slug: z.string().trim().max(120).optional(),
  description: z.string().max(8000).optional(),
  metaTitle: z.string().max(255).optional(),
  metaDescription: z.string().max(500).optional(),
});

const CAT_TAGS = new Set(["h2", "h3", "p", "ul", "li", "strong", "em"]);
function sanitizeCategoryHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|template|noscript)[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g, (m, tag: string) => {
      const t = tag.toLowerCase();
      if (!CAT_TAGS.has(t)) return "";
      return m.startsWith("</") ? `</${t}>` : `<${t}>`;
    })
    .trim();
}

const plainText = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
function clipWords(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const i = cut.lastIndexOf(" ");
  return (i > max * 0.6 ? cut.slice(0, i) : cut.slice(0, max)).replace(/[\s,.;:–-]+$/, "");
}

/**
 * SEO mínimo garantizado para categorías nuevas: metaTitle ≤ 60, metaDescription ≤ 155,
 * descripción HTML con <h2> + párrafos, y slug con la palabra clave del padre (p. ej. figuras-street-fighter).
 */
export function seoCategoryFields(d: z.infer<typeof CategoryPayloadSchema>, parentName: string | null) {
  const head = (parentName || "").split(" ")[0];
  const kw = !parentName || d.name.toLowerCase().includes(head.toLowerCase())
    ? d.name
    : /^funko/i.test(parentName)
      ? `Funko Pop ${d.name}`
      : `${head} de ${d.name}`; // «Figuras de Street Fighter», «Peluches de Sonic»
  const metaTitle = clipWords(plainText(d.metaTitle || "") || `${kw} | Easy Shop`, 60);
  const metaDescription = clipWords(
    plainText(d.metaDescription || "") || `Compra ${kw} en Easy Shop: novedades y coleccionables de ${d.name} al mejor precio, con envío rápido.`,
    155
  );
  let description = sanitizeCategoryHtml(d.description || "");
  if (plainText(description).length < 80) {
    description = `<h2>${kw}</h2><p>Descubre nuestra selección de ${kw.toLowerCase()} en Easy Shop: productos para fans y coleccionistas de ${d.name}, elegidos por su calidad y su precio.</p>`;
  } else if (!/<h2>/i.test(description)) {
    description = `<h2>${kw}</h2>${description}`;
  }
  return { metaTitle, metaDescription, description, defaultSlug: kw };
}
