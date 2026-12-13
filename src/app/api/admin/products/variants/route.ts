import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clientIp } from "@/lib/payments/checkout";
import { ensurePokemonIcon } from "@/lib/pokemon-icons";

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_variant"),
    productId: z.number().int().positive(),
    variantId: z.number().int().positive().optional(),
    attributeValueIds: z.array(z.number().int().positive()).max(10),
    /** suplemento sobre el PVP, IVA incluido (como se ve en la tienda) */
    priceImpactIncl: z.number().min(-10000).max(10000),
    stock: z.number().int().min(-100000).max(1000000),
    sku: z.string().trim().max(64).nullable(),
    ean13: z.string().trim().max(13).nullable(),
    isDefault: z.boolean(),
  }),
  z.object({ action: z.literal("delete_variant"), productId: z.number().int().positive(), variantId: z.number().int().positive() }),
  z.object({ action: z.literal("add_value"), groupId: z.number().int().positive(), name: z.string().trim().min(1).max(100), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional() }),
  z.object({ action: z.literal("add_group"), name: z.string().trim().min(1).max(64) }),
  z.object({
    action: z.literal("set_variant_image"),
    productId: z.number().int().positive(),
    variantId: z.number().int().positive(),
    imageId: z.number().int().positive().nullable(),
  }),
]);

/** Stock del producto = suma de sus combinaciones (como PrestaShop). */
async function syncProductStock(productId: number) {
  const agg = await prisma.productVariant.aggregate({ where: { productId }, _sum: { stock: true }, _count: { _all: true } });
  if (agg._count._all > 0) await prisma.product.update({ where: { id: productId }, data: { stock: agg._sum.stock || 0 } });
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-variants:${clientIp(req.headers)}`, 120, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const raw = await req.json().catch(() => null);
  if (!raw || !validateAdminCsrf(raw.csrfToken)) return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Revisa los datos." }, { status: 400 });
  const d = parsed.data;

  if (d.action === "add_group") {
    const g = await prisma.attributeGroup.create({ data: { name: d.name, publicName: d.name, position: 100 } });
    return NextResponse.json({ ok: true, id: g.id });
  }
  if (d.action === "add_value") {
    const group = await prisma.attributeGroup.findUnique({ where: { id: d.groupId }, select: { name: true } });
    const exists = await prisma.attributeValue.findFirst({ where: { groupId: d.groupId, name: { equals: d.name, mode: "insensitive" } } });
    if (exists) {
      const iconUrl = await ensurePokemonIcon(prisma, exists.id, exists.name, group?.name).catch(() => null);
      return NextResponse.json({ ok: true, id: exists.id, existed: true, iconUrl });
    }
    const v = await prisma.attributeValue.create({ data: { groupId: d.groupId, name: d.name, color: d.color || null, position: 100 } });
    const iconUrl = await ensurePokemonIcon(prisma, v.id, v.name, group?.name).catch(() => null);
    return NextResponse.json({ ok: true, id: v.id, iconUrl });
  }

  const product = await prisma.product.findUnique({ where: { id: d.productId }, select: { id: true, taxRate: true } });
  if (!product) return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });

  if (d.action === "delete_variant") {
    await prisma.productVariant.delete({ where: { id: d.variantId, productId: product.id } });
    await syncProductStock(product.id);
    return NextResponse.json({ ok: true });
  }

  if (d.action === "set_variant_image") {
    const mapPath = path.resolve(process.cwd(), "src", "lib", "variant-images-map.json");
    const rawMap = await fs.readFile(mapPath, "utf8").catch(() => "{}");
    const map = JSON.parse(rawMap || "{}") as Record<string, number[]>;
    const variant = await prisma.productVariant.findFirst({
      where: { id: d.variantId, productId: product.id },
      select: { id: true, legacyId: true },
    });
    if (!variant) return NextResponse.json({ error: "Variante no encontrada." }, { status: 404 });

    const keyId = String(variant.legacyId || variant.id);
    if (d.imageId) {
      const img = await prisma.productImage.findFirst({
        where: { id: d.imageId, productId: product.id },
        select: { id: true, legacyId: true },
      });
      if (!img) return NextResponse.json({ error: "Imagen no encontrada." }, { status: 404 });
      map[keyId] = [img.legacyId || img.id];
      map[String(variant.id)] = [img.legacyId || img.id];
    } else {
      delete map[keyId];
      delete map[String(variant.id)];
    }
    await fs.writeFile(mapPath, JSON.stringify(map), "utf8").catch(() => {});
    // También en la base de datos (el archivo no persiste en producción)
    await prisma.productVariant.update({ where: { id: variant.id }, data: { imageId: d.imageId || null } });
    return NextResponse.json({ ok: true });
  }

  // save_variant: un valor por grupo como máximo.
  const values = await prisma.attributeValue.findMany({ where: { id: { in: d.attributeValueIds } }, select: { id: true, groupId: true } });
  if (values.length !== d.attributeValueIds.length || new Set(values.map((v) => v.groupId)).size !== values.length) {
    return NextResponse.json({ error: "Elige como mucho un valor por atributo." }, { status: 400 });
  }
  if (!values.length) return NextResponse.json({ error: "Elige al menos un atributo." }, { status: 400 });

  // No repetir una combinación que ya existe en el producto.
  const siblings = await prisma.productVariant.findMany({
    where: { productId: product.id, ...(d.variantId ? { id: { not: d.variantId } } : {}) },
    select: { id: true, attributes: { select: { attributeValueId: true } } },
  });
  const key = [...d.attributeValueIds].sort().join(",");
  if (siblings.some((s) => s.attributes.map((a) => a.attributeValueId).sort().join(",") === key)) {
    return NextResponse.json({ error: "Ya existe una combinación con esos atributos." }, { status: 409 });
  }

  const rate = 1 + Number(product.taxRate ?? 21) / 100;
  const data = {
    priceImpact: Math.round((d.priceImpactIncl / rate) * 1e6) / 1e6,
    stock: d.stock,
    sku: d.sku || null,
    ean13: d.ean13 || null,
    isDefault: d.isDefault,
  };
  const variantId = await prisma.$transaction(async (tx) => {
    if (d.isDefault) await tx.productVariant.updateMany({ where: { productId: product.id }, data: { isDefault: false } });
    const v = d.variantId
      ? await tx.productVariant.update({ where: { id: d.variantId, productId: product.id }, data })
      : await tx.productVariant.create({ data: { productId: product.id, ...data } });
    await tx.productVariantAttribute.deleteMany({ where: { variantId: v.id } });
    await tx.productVariantAttribute.createMany({ data: d.attributeValueIds.map((attributeValueId) => ({ variantId: v.id, attributeValueId })) });
    return v.id;
  });
  await syncProductStock(product.id);
  return NextResponse.json({ ok: true, variantId });
}
