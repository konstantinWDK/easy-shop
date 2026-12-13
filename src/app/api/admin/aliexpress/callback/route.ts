import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdminSession } from "@/lib/auth-server";
import { exchangeCode, saveAeSettings } from "@/lib/aliexpress";
import { getSiteUrl } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/secrets";
import { adminUrl } from "@/lib/urls";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export async function GET(req: NextRequest) {
  const siteUrl = getSiteUrl();
  const session = requireAdminSession();
  if (!session) return NextResponse.redirect(new URL("/", siteUrl));

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state") || "";
  const cookieState = req.cookies.get("ae_oauth_state")?.value || "";

  // AliExpress puede omitir `state` al redirigir; exigimos la cookie `httpOnly` de sesión iniciada y, si viene `state`, debe coincidir.
  if (!cookieState || (state && !safeEqual(state, cookieState))) {
    console.error("[aliexpress] OAuth callback state mismatch", { hasCookie: Boolean(cookieState), hasState: Boolean(state) });
    const res = NextResponse.redirect(new URL(adminUrl("/aliexpress/settings?error=invalid_state"), siteUrl));
    res.cookies.delete("ae_oauth_state");
    return res;
  }

  if (!code) {
    const res = NextResponse.redirect(new URL(adminUrl("/aliexpress/settings?error=no_code"), siteUrl));
    res.cookies.delete("ae_oauth_state");
    return res;
  }

  const row = await prisma.aliExpressSetting.findUnique({ where: { id: 1 } });
  if (!row?.appKey || !row?.appSecretEnc) {
    const res = NextResponse.redirect(new URL(adminUrl("/aliexpress/settings?error=no_config"), siteUrl));
    res.cookies.delete("ae_oauth_state");
    return res;
  }

  try {
    const appSecret = decryptSecret(row.appSecretEnc);
    const tokens = await exchangeCode(row.appKey, appSecret, code);

    await saveAeSettings({
      appKey: row.appKey,
      appSecret,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.expiresAt || undefined,
      updatedBy: session.sub,
    });

    const res = NextResponse.redirect(new URL(adminUrl("/aliexpress/settings?ok=1"), siteUrl));
    res.cookies.delete("ae_oauth_state");
    return res;
  } catch (err) {
    console.error("[aliexpress] OAuth callback error:", err);
    const res = NextResponse.redirect(new URL(adminUrl("/aliexpress/settings?error=token_failed"), siteUrl));
    res.cookies.delete("ae_oauth_state");
    return res;
  }
}
