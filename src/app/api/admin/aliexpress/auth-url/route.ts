import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { getAeSettingsForUI, getAuthUrl } from "@/lib/aliexpress";
import { getSiteUrl } from "@/lib/mailer";

const Schema = z.object({ csrfToken: z.string().min(10) });

export async function POST(req: NextRequest) {
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateAdminCsrf(parsed.data.csrfToken)) return NextResponse.json({ error: "CSRF inválido." }, { status: 403 });

  const settings = await getAeSettingsForUI();
  if (!settings.configured || !settings.appKey) {
    return NextResponse.json({ error: "Configura primero App Key y App Secret." }, { status: 400 });
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${getSiteUrl()}/api/admin/aliexpress/callback`;
  const url = getAuthUrl(settings.appKey, redirectUri, state);

  const res = NextResponse.json({ url });
  res.cookies.set("ae_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/admin/aliexpress/callback",
    maxAge: 600,
  });
  return res;
}
