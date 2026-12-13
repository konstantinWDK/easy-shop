import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCustomerSession, validateSessionCsrf } from "@/lib/auth-server";
import { touchThread } from "@/lib/support";

const ReplySchema = z.object({
  csrfToken: z.string().min(10),
  threadId: z.number().int().positive(),
  body: z.string().min(1).max(5000),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`customer-crm:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = ReplySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    if (!validateSessionCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const customerId = Number(session.sub);
    if (!Number.isFinite(customerId)) {
      return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
    }

    const [customer, thread] = await Promise.all([
      prisma.customer.findUnique({ where: { id: customerId }, select: { email: true } }),
      prisma.customerThread.findUnique({ where: { id: parsed.data.threadId } }),
    ]);
    if (!customer || !thread) {
      return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
    }

    const ownsThread =
      thread.customerId === customerId ||
      thread.email.trim().toLowerCase() === customer.email.trim().toLowerCase();
    if (!ownsThread) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }

    const message = await prisma.customerMessage.create({
      data: {
        threadId: thread.id,
        authorType: "CUSTOMER",
        body: parsed.data.body,
        isRead: false,
      },
    });

    await prisma.customerThread.update({
      where: { id: thread.id },
      data: {
        updatedAt: new Date(),
        status: "pending2",
        ...(thread.customerId ? {} : { customerId }),
      },
    });
    await touchThread(prisma, thread.id);

    return NextResponse.json({ ok: true, messageId: message.id });
  } catch {
    return NextResponse.json({ error: "Error guardando el mensaje." }, { status: 500 });
  }
}
