import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";

const FilterSchema = z.object({
  scope: z.enum(["all", "category", "products"]),
  categoryId: z.number().int().positive().nullable().optional(),
  categoryIds: z.array(z.number().int().positive()).max(200).optional(),
  includeSubcategories: z.boolean().optional().default(true),
  productQuery: z.string().max(1000).optional(),
  productIds: z.array(z.number().int().positive()).max(500).optional(),
  onlyActive: z.boolean().optional().default(true),
  minPriceIncl: z.number().min(0).max(100000).nullable().optional(),
  maxPriceIncl: z.number().min(0).max(100000).nullable().optional(),
});

const AdjustmentSchema = z.object({
  mode: z.enum(["percent", "amount_incl"]),
  value: z.number().min(-95).max(1000),
  rounding: z.enum(["none", "99", "95", "90", "integer"]).optional().default("none"),
  adjustVariants: z.boolean().optional().default(true),
});

const RequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("search_products"),
    csrfToken: z.string().min(10),
    q: z.string().trim().min(1).max(100),
  }),
  z.object({
    action: z.literal("preview"),
    csrfToken: z.string().min(10),
    filter: FilterSchema,
    adjustment: AdjustmentSchema,
  }),
  z.object({
    action: z.literal("apply"),
    csrfToken: z.string().min(10),
    filter: FilterSchema,
    adjustment: AdjustmentSchema,
  }),
]);

function applyCommercialRounding(pvp: number, rounding: "none" | "99" | "95" | "90" | "integer"): number {
  const clamped = Math.max(0.01, Math.round(pvp * 100) / 100);
  if (rounding === "none") return clamped;
  if (rounding === "integer") return Math.max(1, Math.round(clamped));
  const targetCents = rounding === "99" ? 0.99 : rounding === "95" ? 0.95 : 0.9;
  const floorEur = Math.floor(clamped);
  const candidate = floorEur + targetCents;
  if (clamped - candidate > 0.5 && floorEur + 1 + targetCents > 0) {
    return Math.round((floorEur + 1 + targetCents) * 100) / 100;
  }
  return Math.max(targetCents, Math.round(candidate * 100) / 100);
}

function computeNewPrices(
  currentExcl: number,
  taxRate: number,
  adj: z.infer<typeof AdjustmentSchema>
) {
  const rate = 1 + (Number.isFinite(taxRate) ? taxRate : 21) / 100;
  const currentIncl = Math.round(currentExcl * rate * 100) / 100;
  let rawNewIncl = currentIncl;
  if (adj.mode === "percent") {
    rawNewIncl = currentIncl * (1 + adj.value / 100);
  } else {
    rawNewIncl = currentIncl + adj.value;
  }
  const newIncl = applyCommercialRounding(rawNewIncl, adj.rounding);
  const newExcl = Math.round((newIncl / rate) * 1e6) / 1e6;
  return { currentIncl, newIncl, newExcl };
}

async function resolveCategoryIds(rootIds: number[], includeSubcategories: boolean): Promise<number[]> {
  if (!includeSubcategories) return Array.from(new Set(rootIds));
  const cats = await prisma.category.findMany({ select: { id: true, parentId: true } });
  const children = new Map<number, number[]>();
  for (const c of cats) {
    if (c.parentId != null) {
      children.set(c.parentId, [...(children.get(c.parentId) ?? []), c.id]);
    }
  }
  const set = new Set<number>(rootIds);
  const stack = [...rootIds];
  while (stack.length) {
    const id = stack.pop()!;
    for (const childId of children.get(id) ?? []) {
      if (!set.has(childId)) {
        set.add(childId);
        stack.push(childId);
      }
    }
  }
  return Array.from(set);
}

async function findMatchingProducts(filter: z.infer<typeof FilterSchema>) {
  const where: Record<string, unknown> = {};
  if (filter.onlyActive) where.active = true;

  if (filter.scope === "category") {
    const roots = Array.from(
      new Set([...(filter.categoryIds || []), ...(filter.categoryId ? [filter.categoryId] : [])])
    );
    if (!roots.length) {
      throw new Error("Selecciona al menos una categoría.");
    }
    const catIds = await resolveCategoryIds(roots, filter.includeSubcategories);
    where.OR = [
      { defaultCategoryId: { in: catIds } },
      { categories: { some: { categoryId: { in: catIds } } } },
    ];
  } else if (filter.scope === "products") {
    const explicitIds = filter.productIds || [];
    const tokens = (filter.productQuery || "")
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const numIds = Array.from(new Set([...explicitIds, ...tokens.filter((t) => /^\d+$/.test(t)).map(Number)]));
    const skus = tokens.filter((t) => !/^\d+$/.test(t));

    if (!numIds.length && !skus.length) {
      throw new Error("Indica al menos un producto (por buscador, ID o referencia SKU).");
    }
    const orList: Array<Record<string, unknown>> = [];
    if (numIds.length) orList.push({ id: { in: numIds } });
    if (skus.length) orList.push({ sku: { in: skus } });
    where.OR = orList;
  }

  const rows = await prisma.product.findMany({
    where,
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      sku: true,
      price: true,
      taxRate: true,
      active: true,
      defaultCategory: { select: { name: true } },
      _count: { select: { variants: true } },
    },
  });

  const minIncl = filter.minPriceIncl ?? null;
  const maxIncl = filter.maxPriceIncl ?? null;

  return rows.filter((r) => {
    const rate = 1 + Number(r.taxRate ?? 21) / 100;
    const pvp = Math.round(Number(r.price) * rate * 100) / 100;
    if (minIncl != null && pvp < minIncl) return false;
    if (maxIncl != null && pvp > maxIncl) return false;
    return true;
  });
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-prices:${clientIp(req.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const raw = await req.json().catch(() => null);
  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  if (!validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }

  const d = parsed.data;

  if (d.action === "search_products") {
    const q = d.q;
    const items = await prisma.product.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
          ...(/^\d+$/.test(q) ? [{ id: Number(q) }] : []),
        ],
      },
      orderBy: [{ active: "desc" }, { id: "desc" }],
      take: 25,
      select: { id: true, name: true, sku: true, price: true, taxRate: true, active: true },
    });
    return NextResponse.json({
      ok: true,
      products: items.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        active: p.active,
        priceIncl: Math.round(Number(p.price) * (1 + Number(p.taxRate ?? 21) / 100) * 100) / 100,
      })),
    });
  }

  try {
    const matched = await findMatchingProducts(d.filter);

    if (d.action === "preview") {
      const preview = matched.slice(0, 100).map((p) => {
        const taxRate = Number(p.taxRate ?? 21);
        const calc = computeNewPrices(Number(p.price), taxRate, d.adjustment);
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          active: p.active,
          categoryName: p.defaultCategory?.name || "—",
          variantCount: p._count.variants,
          currentExcl: Math.round(Number(p.price) * 1e6) / 1e6,
          currentIncl: calc.currentIncl,
          newIncl: calc.newIncl,
          newExcl: calc.newExcl,
          diffIncl: Math.round((calc.newIncl - calc.currentIncl) * 100) / 100,
        };
      });
      return NextResponse.json({ ok: true, totalMatched: matched.length, preview });
    }

    if (d.action === "apply") {
      if (matched.length === 0) {
        return NextResponse.json({ error: "No hay productos que cumplan esas reglas." }, { status: 400 });
      }
      if (d.adjustment.value === 0 && d.adjustment.rounding === "none") {
        return NextResponse.json({ error: "El cambio indicado es 0." }, { status: 400 });
      }

      const factor = d.adjustment.mode === "percent" ? 1 + d.adjustment.value / 100 : null;
      await prisma.$transaction(async (tx) => {
        for (const p of matched) {
          const taxRate = Number(p.taxRate ?? 21);
          const calc = computeNewPrices(Number(p.price), taxRate, d.adjustment);
          await tx.product.update({
            where: { id: p.id },
            data: { price: calc.newExcl },
          });
          if (d.adjustment.adjustVariants && factor !== null && p._count.variants > 0) {
            const variants = await tx.productVariant.findMany({
              where: { productId: p.id },
              select: { id: true, priceImpact: true },
            });
            for (const v of variants) {
              const imp = Number(v.priceImpact);
              if (imp !== 0) {
                await tx.productVariant.update({
                  where: { id: v.id },
                  data: { priceImpact: Math.round(imp * factor * 1e6) / 1e6 },
                });
              }
            }
          }
        }
      });

      return NextResponse.json({
        ok: true,
        updatedCount: matched.length,
        message: `✓ Se han actualizado ${matched.length} producto(s) correctamente.`,
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error procesando precios." },
      { status: 400 }
    );
  }

  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}
