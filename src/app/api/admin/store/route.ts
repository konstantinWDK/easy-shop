import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { loadStoreConfig } from "@/lib/store-config";

const Schema = z.object({
  csrfToken: z.string().min(10),
  storeName: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(180).default(""),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#111827"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#f59e0b"),
  theme: z.enum(["default"]).default("default"),
  announcementText: z.string().trim().max(240).default(""),
  contactEmail: z.string().trim().email().max(255),
  footerDescription: z.string().trim().max(500).nullable().optional(),
});

export async function GET() {
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const config = await loadStoreConfig();
  return NextResponse.json({ config });
}

export async function PUT(req: NextRequest) {
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (!validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "CSRF inválido" }, { status: 403 });
  }

  const { csrfToken: _csrf, ...data } = parsed.data;
  const saved = await prisma.storeSetting.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      ...data,
      logoUrl: data.logoUrl || null,
      footerDescription: data.footerDescription || null,
    },
    update: {
      ...data,
      logoUrl: data.logoUrl || null,
      footerDescription: data.footerDescription || null,
    },
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, config: saved });
}
