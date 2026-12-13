import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, CUSTOMER_COOKIE_NAME, validateSessionCsrf } from "@/lib/auth-server";

export async function POST(req: NextRequest) {
  let csrfToken = req.headers.get("x-csrf-token");
  if (!csrfToken) {
    try {
      const body = await req.json();
      csrfToken = body?.csrfToken;
    } catch {
      // ignore empty body
    }
  }

  if (!validateSessionCsrf(csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido" }, { status: 403 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  res.cookies.set({
    name: CUSTOMER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
