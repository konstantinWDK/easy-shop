import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_feature"),
    csrfToken: z.string().min(10),
    name: z.string().trim().min(1).max(100),
  }),
  z.object({
    action: z.literal("assign_feature"),
    csrfToken: z.string().min(10),
    productId: z.number().int().positive(),
    featureId: z.number().int().positive(),
    featureValueId: z.number().int().positive().optional(),
    customValue: z.string().trim().min(1).max(200).optional(),
  }),
  z.object({
    action: z.literal("remove_feature"),
    csrfToken: z.string().min(10),
    productId: z.number().int().positive(),
    featureId: z.number().int().positive(),
    featureValueId: z.number().int().positive(),
  }),
]);

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-prod-feat:${clientIp(req.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const raw = await req.json().catch(() => null);
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  if (!validateAdminCsrf(d.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }

  if (d.action === "create_feature") {
    const existing = await prisma.feature.findFirst({
      where: { name: { equals: d.name, mode: "insensitive" } },
    });
    if (existing) {
      return NextResponse.json({ ok: true, feature: existing, existed: true });
    }
    const created = await prisma.feature.create({
      data: { name: d.name, position: 100 },
    });
    return NextResponse.json({ ok: true, feature: created });
  }

  if (d.action === "assign_feature") {
    let valId = d.featureValueId;
    let valName = "";

    if (!valId && d.customValue) {
      const existingVal = await prisma.featureValue.findFirst({
        where: {
          featureId: d.featureId,
          value: { equals: d.customValue, mode: "insensitive" },
        },
      });
      if (existingVal) {
        valId = existingVal.id;
        valName = existingVal.value;
      } else {
        const createdVal = await prisma.featureValue.create({
          data: { featureId: d.featureId, value: d.customValue },
        });
        valId = createdVal.id;
        valName = createdVal.value;
      }
    } else if (valId) {
      const found = await prisma.featureValue.findUnique({ where: { id: valId } });
      if (!found || found.featureId !== d.featureId) {
        return NextResponse.json({ error: "Valor de característica inválido." }, { status: 400 });
      }
      valName = found.value;
    } else {
      return NextResponse.json({ error: "Indica un valor." }, { status: 400 });
    }

    const feature = await prisma.feature.findUnique({ where: { id: d.featureId } });
    if (!feature) {
      return NextResponse.json({ error: "Característica no encontrada." }, { status: 404 });
    }

    await prisma.productFeature.upsert({
      where: {
        productId_featureId_featureValueId: {
          productId: d.productId,
          featureId: d.featureId,
          featureValueId: valId,
        },
      },
      update: {},
      create: {
        productId: d.productId,
        featureId: d.featureId,
        featureValueId: valId,
      },
    });

    return NextResponse.json({
      ok: true,
      assigned: {
        featureId: d.featureId,
        featureName: feature.name,
        featureValueId: valId,
        valueName: valName,
      },
    });
  }

  if (d.action === "remove_feature") {
    await prisma.productFeature.deleteMany({
      where: {
        productId: d.productId,
        featureId: d.featureId,
        featureValueId: d.featureValueId,
      },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no soportada." }, { status: 400 });
}
