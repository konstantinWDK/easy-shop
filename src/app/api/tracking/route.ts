import { NextRequest, NextResponse } from "next/server";
import { fetchLiveTracking } from "@/lib/tracking";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!checkRateLimit(`tracking:${ip}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas consultas de seguimiento." }, { status: 429 });
  }

  const number = req.nextUrl.searchParams.get("number")?.trim();
  if (!number || number.length < 5) {
    return NextResponse.json({ error: "Indica un número de seguimiento válido." }, { status: 400 });
  }

  const tracking = await fetchLiveTracking(number);
  return NextResponse.json(tracking);
}
