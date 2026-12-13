import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clearDiscountCache } from "@/lib/discounts";

const DiscountActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_catalog_rule"),
    csrfToken: z.string().min(10),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal("create_catalog_rule"),
    csrfToken: z.string().min(10),
    name: z.string().min(2).max(120),
    target: z.enum(["category", "product"]),
    categoryId: z.number().int().positive().optional(),
    /** id o referencia (SKU) del producto */
    product: z.string().min(1).max(64).optional(),
    reductionType: z.enum(["percentage", "amount"]),
    reductionValue: z.number().positive().max(500),
    startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  z.object({
    action: z.literal("delete_catalog_rule"),
    csrfToken: z.string().min(10),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal("toggle_cart_rule"),
    csrfToken: z.string().min(10),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal("create_cart_rule"),
    csrfToken: z.string().min(10),
    name: z.string().min(2).max(120),
    code: z.string().min(2).max(32),
    description: z.string().max(250).optional(),
    reductionPercent: z.number().min(0).max(100),
    reductionAmount: z.number().min(0).max(500),
    quantityAvailable: z.number().int().min(1),
    endsAt: z.string().min(8).max(20),
  }),
  z.object({
    action: z.literal("bulk_price_adjustment"),
    csrfToken: z.string().min(10),
    categoryId: z.number().int().nonnegative(),
    percentChange: z.number().min(-80).max(200),
    markOnSale: z.boolean(),
  }),
]);

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-disc:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = DiscountActionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Parámetros de regla inválidos." }, { status: 400 });
    }

    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const data = parsed.data;

    // Rebajas de catálogo (PriceDiscount): precio rebajado y anterior tachado en la tienda
    if (data.action === "toggle_catalog_rule") {
      const d = await prisma.priceDiscount.findUnique({ where: { id: data.id }, select: { active: true } });
      if (!d) return NextResponse.json({ error: "Rebaja no encontrada." }, { status: 404 });
      await prisma.priceDiscount.update({ where: { id: data.id }, data: { active: !d.active } });
      clearDiscountCache();
      return NextResponse.json({ ok: true });
    }

    if (data.action === "delete_catalog_rule") {
      await prisma.priceDiscount.delete({ where: { id: data.id } }).catch(() => null);
      clearDiscountCache();
      return NextResponse.json({ ok: true });
    }

    if (data.action === "create_catalog_rule") {
      if (data.reductionType === "percentage" && data.reductionValue > 90)
        return NextResponse.json({ error: "El porcentaje máximo es 90 %." }, { status: 400 });
      let productId: number | null = null;
      let categoryId: number | null = null;
      if (data.target === "product") {
        const ref = (data.product || "").trim();
        const byId = /^\d+$/.test(ref) ? await prisma.product.findUnique({ where: { id: Number(ref) }, select: { id: true } }) : null;
        const found = byId || (await prisma.product.findFirst({ where: { sku: ref }, select: { id: true } }));
        if (!found) return NextResponse.json({ error: `No encuentro ningún producto con ID o referencia «${ref}».` }, { status: 404 });
        productId = found.id;
      } else {
        if (!data.categoryId) return NextResponse.json({ error: "Elige una categoría." }, { status: 400 });
        categoryId = data.categoryId;
      }
      const startsAt = data.startsAt ? new Date(`${data.startsAt}T00:00:00`) : null;
      const endsAt = data.endsAt ? new Date(`${data.endsAt}T23:59:59`) : null;
      if (startsAt && endsAt && endsAt <= startsAt)
        return NextResponse.json({ error: "La fecha final tiene que ser posterior a la inicial." }, { status: 400 });
      await prisma.priceDiscount.create({
        data: {
          name: data.name,
          productId,
          categoryId,
          type: data.reductionType === "amount" ? "amount" : "percent",
          value: data.reductionValue,
          startsAt,
          endsAt,
          active: true,
        },
      });
      clearDiscountCache();
      return NextResponse.json({ ok: true });
    }

    if (data.action === "toggle_cart_rule") {
      const rule = await prisma.cartRule.findUnique({ where: { id: data.id }, select: { active: true } });
      if (!rule) return NextResponse.json({ error: "Cupón no encontrado." }, { status: 404 });
      await prisma.cartRule.update({ where: { id: data.id }, data: { active: !rule.active } });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "create_cart_rule") {
      const code = data.code.toUpperCase().replace(/\s+/g, "").trim();
      if (await prisma.cartRule.findUnique({ where: { code }, select: { id: true } })) {
        return NextResponse.json({ error: "Ya existe un cupón con ese código." }, { status: 409 });
      }
      await prisma.cartRule.create({
        data: {
          name: data.name,
          code,
          description: data.description || data.name,
          reductionPercent: data.reductionPercent,
          reductionAmount: data.reductionAmount,
          quantity: data.quantityAvailable,
          quantityPerUser: 1,
          startsAt: new Date(),
          endsAt: new Date(`${data.endsAt}T23:59:59`),
          active: true,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "bulk_price_adjustment") {
      const factor = 1 + data.percentChange / 100;
      const whereClause =
        data.categoryId > 0
          ? {
              OR: [
                { defaultCategoryId: data.categoryId },
                { categories: { some: { categoryId: data.categoryId } } },
              ],
            }
          : {};

      const matchingProducts = await prisma.product.findMany({
        where: whereClause,
        select: { id: true, price: true },
      });

      let updatedCount = 0;
      for (const p of matchingProducts) {
        const newPrice = Math.max(0.1, Number((Number(p.price) * factor).toFixed(4)));
        await prisma.product.update({
          where: { id: p.id },
          data: {
            price: newPrice,
            onSale: data.markOnSale,
          },
        });
        updatedCount++;
      }

      return NextResponse.json({ ok: true, updatedCount });
    }

    return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Error guardando regla de descuento." }, { status: 500 });
  }
}

