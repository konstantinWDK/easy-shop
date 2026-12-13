import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth-server";
import { getPayPalConfig, getLegacyPayPalConfig, testPayPalConnection } from "@/lib/payments/paypal";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const primaryCfg = getPayPalConfig();
  const legacyCfg = getLegacyPayPalConfig();

  const primaryResult = primaryCfg ? await testPayPalConnection(primaryCfg) : null;
  const legacyResult = legacyCfg ? await testPayPalConnection(legacyCfg) : null;

  return NextResponse.json({
    ok: true,
    primary: primaryResult
      ? {
          configured: true,
          ok: primaryResult.ok,
          appId: primaryResult.appId,
          error: primaryResult.error,
          latencyMs: primaryResult.latencyMs,
          mode: primaryCfg?.mode,
        }
      : { configured: false },
    legacy: legacyResult
      ? {
          configured: true,
          ok: legacyResult.ok,
          appId: legacyResult.appId,
          error: legacyResult.error,
          latencyMs: legacyResult.latencyMs,
        }
      : { configured: false },
  });
}
