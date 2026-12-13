import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncOrderTrackingWithAliExpress } from "@/app/api/admin/aliexpress/orders/route";

export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  const querySecret = req.nextUrl.searchParams.get("secret") || "";
  const validSecret = process.env.CRON_SECRET || process.env.JWT_SECRET_KEY;
  if (!validSecret) return true;
  return token === validSecret || querySecret === validSecret;
}

export async function GET(req: NextRequest) {
  return handleSync(req);
}

export async function POST(req: NextRequest) {
  return handleSync(req);
}

async function handleSync(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // Buscar todos los pedidos con la automatización activa y pendientes de notificación
  const orders = await prisma.order.findMany({
    where: {
      autoTrackingNotify: true,
      supplierOrderId: { not: null },
      trackingNotifiedAt: null,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, reference: true, supplierOrderId: true, stateId: true },
  });

  const results: any[] = [];
  let preparingCount = 0;
  let shippedCount = 0;

  for (const o of orders) {
    if (!o.supplierOrderId?.trim()) continue;
    try {
      const res = await syncOrderTrackingWithAliExpress(o.id, o.supplierOrderId);
      if (res.ok) {
        if ((res as any).transitionedToPreparing) preparingCount++;
        if ((res as any).transitionedToShipped) shippedCount++;
        results.push({
          id: o.id,
          reference: o.reference,
          status: res.statusLabel,
          hasTracking: res.hasTracking,
          transitionedToPreparing: (res as any).transitionedToPreparing || false,
          transitionedToShipped: (res as any).transitionedToShipped || false,
        });
      }
    } catch (e: any) {
      results.push({ id: o.id, reference: o.reference, error: e?.message || "Error" });
    }
  }

  return NextResponse.json({
    ok: true,
    checked: orders.length,
    preparingCount,
    shippedCount,
    results,
  });
}
