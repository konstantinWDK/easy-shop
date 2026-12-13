import { NextResponse } from "next/server";
import { getPayPalConfig } from "@/lib/payments/paypal";

export const dynamic = "force-dynamic";

/** Client ID público de PayPal (no es secreto) y si la tienda está en modo pruebas. */
export function GET() {
  const cfg = getPayPalConfig();
  return NextResponse.json(
    { clientId: cfg?.clientId || "", sandbox: cfg?.mode === "sandbox" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
