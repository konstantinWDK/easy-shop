import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { saveAeSettings } from "@/lib/aliexpress";

const Schema = z.object({
  csrfToken: z.string().min(10),
  appKey: z.string().trim().min(1).max(128),
  appSecret: z.string().trim().max(256).optional(),
});

export async function POST(req: NextRequest) {
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateAdminCsrf(parsed.data.csrfToken)) return NextResponse.json({ error: "CSRF inválido." }, { status: 403 });

  if (!parsed.data.appSecret) {
    // Only update appKey, keep existing secret
    const { prisma } = await import("@/lib/prisma");
    await prisma.aliExpressSetting.upsert({
      where: { id: 1 },
      create: { id: 1, appKey: parsed.data.appKey, updatedBy: session.sub },
      update: { appKey: parsed.data.appKey, updatedBy: session.sub },
    });
  } else {
    await saveAeSettings({
      appKey: parsed.data.appKey,
      appSecret: parsed.data.appSecret,
      updatedBy: session.sub,
    });
  }

  return NextResponse.json({ ok: true });
}
