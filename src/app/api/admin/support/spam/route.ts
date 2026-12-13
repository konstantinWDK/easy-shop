import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { moveToSpamFolder } from "@/lib/mail-inbox";
import { clientIp } from "@/lib/payments/checkout";

const Schema = z.object({
  csrfToken: z.string().min(10),
  threadIds: z.array(z.number().int().positive()).min(1).max(500),
  action: z.enum(["spam", "not_spam"]),
  /** mover también los correos del buzón a la carpeta Spam (por defecto sí) */
  moveMail: z.boolean().optional(),
});

/** Marcar conversaciones como spam (se ocultan, se bloquea el remitente y su correo va a Spam) o recuperarlas. */
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-spam:${clientIp(req.headers)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  if (!validateAdminCsrf(parsed.data.csrfToken)) return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  const { threadIds, action } = parsed.data;

  const threads = await prisma.customerThread.findMany({
    where: { id: { in: threadIds } },
    select: { id: true, email: true, channel: true, messages: { where: { emailMessageId: { not: null } }, select: { emailMessageId: true } } },
  });
  if (!threads.length) return NextResponse.json({ error: "No se encontraron las conversaciones." }, { status: 404 });
  const emails = Array.from(new Set(threads.map((t) => t.email.trim().toLowerCase()).filter(Boolean)));

  if (action === "not_spam") {
    await prisma.$transaction([
      prisma.customerThread.updateMany({ where: { id: { in: threads.map((t) => t.id) } }, data: { status: "open" } }),
      prisma.supportBlock.deleteMany({ where: { value: { in: emails } } }),
    ]);
    return NextResponse.json({ ok: true, updated: threads.length });
  }

  await prisma.customerThread.updateMany({ where: { id: { in: threads.map((t) => t.id) } }, data: { status: "spam" } });
  for (const e of emails) {
    await prisma.supportBlock.upsert({ where: { value: e }, update: {}, create: { value: e, reason: "Marcado como spam en el panel" } });
  }

  let moved = 0;
  let mailError: string | null = null;
  if (parsed.data.moveMail !== false) {
    try {
      const r = await moveToSpamFolder({
        messageIds: threads.flatMap((t) => t.messages.map((m) => m.emailMessageId!)),
        contactEmails: emails,
      });
      moved = r.moved;
    } catch (err) {
      mailError = (err as Error).message;
    }
  }
  return NextResponse.json({ ok: true, updated: threads.length, blocked: emails.length, movedMails: moved, mailError });
}
