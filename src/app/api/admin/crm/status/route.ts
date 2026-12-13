import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clientIp } from "@/lib/payments/checkout";

const StatusSchema = z.object({
  csrfToken: z.string().min(10),
  threadId: z.number().int().positive().optional(),
  threadIds: z.array(z.number().int().positive()).min(1).max(500).optional(),
  status: z.enum(["open", "pending1", "pending2", "closed", "spam"]),
});

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-crm-status:${clientIp(req.headers)}`, 100, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const json = await req.json().catch(() => null);
    const parsed = StatusSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }

    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const ids = parsed.data.threadIds?.length
      ? parsed.data.threadIds
      : parsed.data.threadId
      ? [parsed.data.threadId]
      : [];

    if (!ids.length) {
      return NextResponse.json({ error: "No se indicaron conversaciones." }, { status: 400 });
    }

    const r = await prisma.customerThread.updateMany({
      where: { id: { in: ids } },
      data: {
        status: parsed.data.status,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({
      ok: true,
      updated: r.count,
      status: parsed.data.status,
    });
  } catch (err) {
    return NextResponse.json({ error: "Error al actualizar estado." }, { status: 500 });
  }
}
