import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiJson, audit, requireCatalogApi } from "@/lib/catalog-integration";
import { touchThread } from "@/lib/support";

export const dynamic = "force-dynamic";

const StatusSchema = z.object({
  threadId: z.number().int().positive().optional(),
  threadIds: z.array(z.number().int().positive()).min(1).max(500).optional(),
  status: z.enum(["open", "closed", "pending1", "pending2", "spam"]),
});

export async function POST(req: NextRequest) {
  const denied = await requireCatalogApi(req, "crm-status", 120, "write");
  if (denied) return denied;

  const json = await req.json().catch(() => null);
  const parsed = StatusSchema.safeParse(json);
  if (!parsed.success) {
    return apiJson({ error: "Datos inválidos", issues: parsed.error.issues }, 400);
  }

  const { status } = parsed.data;
  const ids = parsed.data.threadIds?.length
    ? parsed.data.threadIds
    : parsed.data.threadId
    ? [parsed.data.threadId]
    : [];

  if (!ids.length) {
    return apiJson({ error: "No se indicaron conversaciones" }, 400);
  }

  const r = await prisma.customerThread.updateMany({
    where: { id: { in: ids } },
    data: {
      status,
      updatedAt: new Date(),
    },
  });

  if (status === "pending2" || status === "closed") {
    await prisma.customerMessage.updateMany({
      where: { threadId: { in: ids }, authorType: "CUSTOMER", isRead: false },
      data: { isRead: true },
    });
  }

  for (const id of ids) {
    await touchThread(prisma, id).catch(() => null);
  }

  audit(req, "crm-status", { ids, status, updated: r.count });

  return apiJson({
    ok: true,
    updated: r.count,
    status,
    ids,
  });
}
