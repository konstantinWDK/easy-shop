import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { importInbox } from "@/lib/mail-inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const Schema = z.object({ csrfToken: z.string().min(10) });

/** Botón "Comprobar correo": importa los correos de clientes nuevos del buzón al CRM. */
export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-fetch-mail:${clientIp}`, 4, 60_000)) {
    return NextResponse.json({ error: "Espera un momento antes de volver a comprobar." }, { status: 429 });
  }
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }
  try {
    const result = await importInbox();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
