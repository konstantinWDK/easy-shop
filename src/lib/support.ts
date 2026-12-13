import type { Prisma, PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

/** Recalcula quién escribió el último mensaje público de la conversación y cuándo. */
export async function touchThread(db: Db, threadId: number): Promise<void> {
  const last = await db.customerMessage.findFirst({
    where: { threadId, isPrivate: false },
    orderBy: { createdAt: "desc" },
    select: { authorType: true, createdAt: true },
  });
  await db.customerThread.update({
    where: { id: threadId },
    data: {
      lastAuthorType: last?.authorType ?? null,
      lastMessageAt: last?.createdAt ?? null,
    },
  });
}

/** Asunto sin prefijos de respuesta/reenvío, para agrupar correos del mismo hilo. */
export function normalizeSubject(subject: string | null | undefined): string {
  let s = (subject || "").trim();
  for (let i = 0; i < 5; i++) {
    const next = s.replace(/^\s*(re|fw|fwd|rv|reenv|resp|aw|wg)\s*(\[\d+\])?\s*:\s*/i, "");
    if (next === s) break;
    s = next;
  }
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Referencias de pedido tipo PrestaShop (9 letras) o de la v2 (JM + alfanumérico). */
export function findOrderReferences(text: string): string[] {
  const refs = new Set<string>();
  for (const m of text.matchAll(/\b([A-Z]{9}|JM[A-Z0-9-]{6,12})\b/gi)) {
    refs.add(m[1].toUpperCase());
  }
  return Array.from(refs);
}

/** Extrae correos electrónicos mencionados en un texto, excluyendo los de la propia tienda. */
export function findEmailAddresses(text: string, exclude: string[] = []): string[] {
  const skip = new Set([
    "info@example.com",
    "no-reply@example.com",
    "noreply@example.com",
    ...exclude.map((e) => e.trim().toLowerCase()).filter(Boolean),
  ]);
  const emails = new Set<string>();
  for (const m of text.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
    const e = m[0].toLowerCase();
    if (!skip.has(e)) emails.add(e);
  }
  return Array.from(emails);
}

/**
 * Cruza un mensaje entrante con cliente y pedido aunque el usuario escriba desde otro email,
 * buscando referencias de pedido o correos electrónicos proporcionados en asunto/cuerpo.
 */
export async function resolveCustomerAndOrder(
  db: Db,
  input: { fromEmail?: string | null; subject?: string | null; body?: string | null }
): Promise<{
  customerId: number | null;
  orderId: number | null;
  matchedByOrderRef: boolean;
  matchedByMentionedEmail: boolean;
}> {
  const from = (input.fromEmail || "").trim().toLowerCase();
  const fullText = `${input.subject || ""}\n${(input.body || "").slice(0, 8000)}`;

  const refs = findOrderReferences(fullText);
  const orderByRef = refs.length
    ? await db.order.findFirst({
        where: { reference: { in: refs } },
        orderBy: { id: "desc" },
        select: { id: true, customerId: true },
      })
    : null;

  let customer = from
    ? await db.customer.findFirst({
        where: { email: from, deleted: false },
        orderBy: { id: "desc" },
        select: { id: true },
      })
    : null;

  let matchedByMentionedEmail = false;
  if (!customer) {
    const mentionedEmails = findEmailAddresses(fullText, from ? [from] : []);
    if (mentionedEmails.length > 0) {
      customer = await db.customer.findFirst({
        where: { email: { in: mentionedEmails }, deleted: false },
        orderBy: { id: "desc" },
        select: { id: true },
      });
      if (customer) matchedByMentionedEmail = true;
    }
  }

  let orderId: number | null = orderByRef?.id ?? null;
  const customerId: number | null = customer?.id ?? orderByRef?.customerId ?? null;

  // Si escribió desde otro correo indicando el email de su cuenta (sin referencia explícita),
  // asociamos su pedido más reciente para que aparezca en el historial del pedido.
  if (!orderId && matchedByMentionedEmail && customerId) {
    const latestOrder = await db.order.findFirst({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    orderId = latestOrder?.id ?? null;
  }

  return {
    customerId,
    orderId,
    matchedByOrderRef: Boolean(orderByRef),
    matchedByMentionedEmail,
  };
}

export const SUPPORT_STATUS: Record<string, { label: string; className: string; dot: string }> = {
  open: { label: "Abierta", className: "bg-emerald-50 text-emerald-700 border border-emerald-200", dot: "bg-emerald-500" },
  pending2: { label: "Atendido / En gestión", className: "bg-blue-50 text-blue-700 border border-blue-200", dot: "bg-blue-500" },
  pending1: { label: "A la espera de cliente", className: "bg-amber-50 text-amber-700 border border-amber-200", dot: "bg-amber-500" },
  closed: { label: "Cerrada", className: "bg-slate-100 text-slate-600 border border-slate-200", dot: "bg-slate-400" },
  spam: { label: "Spam", className: "bg-red-50 text-red-700 border border-red-200", dot: "bg-red-500" },
};

/** ¿Este remitente está bloqueado (email exacto o su dominio)? */
export async function isBlockedSender(db: Db, email: string): Promise<boolean> {
  const e = email.trim().toLowerCase();
  const domain = e.split("@")[1];
  return Boolean(
    await db.supportBlock.findFirst({ where: { value: { in: domain ? [e, `@${domain}`] : [e] } }, select: { id: true } })
  );
}

/** Ventana de "pendientes": lo más antiguo se considera histórico (PrestaShop nunca cerraba hilos). */
export const SUPPORT_PENDING_DAYS = 90;

export function unansweredWhere(): Prisma.CustomerThreadWhereInput {
  return {
    lastAuthorType: "CUSTOMER",
    status: { notIn: ["closed", "spam"] },
    lastMessageAt: { gte: new Date(Date.now() - SUPPORT_PENDING_DAYS * 86400_000) },
  };
}
