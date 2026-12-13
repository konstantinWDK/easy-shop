import { ImapFlow, type FetchMessageObject } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import { prisma } from "./prisma";
import { loadSmtpConfig } from "./smtp-config";
import { isBlockedSender, normalizeSubject, resolveCustomerAndOrder, touchThread } from "./support";

/**
 * Importa al CRM los correos de clientes que llegan al buzón (info@example.com).
 * Descarta spam, boletines, rebotes, avisos automáticos de la propia tienda y publicidad
 * de proveedores. Es idempotente: cada correo se identifica por su Message-ID.
 */

const IMAP_HOST = process.env.IMAP_HOST || "mail.example.com";
const IMAP_PORT = Number(process.env.IMAP_PORT || 993);
const OWN_DOMAINS = ["example.com"];

/** Proveedores de correo personal: un particular que escribe desde aquí casi siempre es un cliente. */
const PERSONAL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "hotmail.com", "hotmail.es", "outlook.com", "outlook.es", "live.com",
  "live.es", "msn.com", "yahoo.com", "yahoo.es", "ymail.com", "icloud.com", "me.com", "mac.com",
  "aol.com", "gmx.com", "gmx.es", "protonmail.com", "proton.me", "telefonica.net", "movistar.es",
  "orange.es", "vodafone.es", "terra.es", "ono.com", "euskaltel.net", "hotmail.fr", "gmail.es",
]);

/** Asuntos que solo escribe un cliente. */
const CUSTOMER_SUBJECT =
  /\b(mi pedido|pedido no|no (me )?ha llegado|no he recibido|devoluci[oó]n|devolver|reembolso|reclamaci[oó]n|cancelar (mi |el )?pedido|seguimiento (de|del) (mi )?pedido|factura de mi)\b/i;

/** Asuntos típicos de publicidad o captación B2B. */
const PROMO_SUBJECT =
  /(black friday|cyber monday|newsletter|webinar|catálogo|catalogo|oferta exclusiva|limited time|unsubscribe|proveedor|supplier|wholesale|custom (tote|bags)|seo|marketing|backlinks|invitaci[oó]n de walmart|gmv|tiktok|cluster|directorio)/i;

export type Verdict = { keep: boolean; reason: string };

export function classifyEmail(
  mail: ParsedMail,
  opts: { knownCustomer: boolean; repliesToUs: boolean; mentionsRealOrder: boolean }
): Verdict {
  const fromAddr = (mail.from?.value?.[0]?.address || "").toLowerCase();
  const domain = fromAddr.split("@")[1] || "";
  const subject = mail.subject || "";
  const h = mail.headers;
  const header = (k: string) => String(h.get(k) ?? "").toLowerCase();

  if (!fromAddr) return { keep: false, reason: "sin remitente" };
  if (header("x-spam-flag").includes("yes") || /\*\*\*spam\*\*\*/i.test(subject)) return { keep: false, reason: "spam" };
  if (/^(mailer-daemon|postmaster|no-?reply|noreply|do-?not-?reply|bounce|notifications?)@/i.test(fromAddr) ||
      /undelivered mail|delivery status notification|returned to sender|mail delivery failed/i.test(subject))
    return { keep: false, reason: "rebote/automático" };
  if (OWN_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))) return { keep: false, reason: "aviso de la propia tienda" };
  if (opts.repliesToUs) return { keep: true, reason: "respuesta a un correo nuestro" };
  if (h.has("list-unsubscribe") || h.has("list-id") || /bulk|list|junk/.test(header("precedence")) ||
      (header("auto-submitted") && header("auto-submitted") !== "no"))
    return { keep: false, reason: "masivo/boletín" };
  if (opts.knownCustomer) return { keep: true, reason: "cliente registrado" };

  // Una referencia de pedido que existe en la tienda es la señal más fiable.
  if (opts.mentionsRealOrder && !PROMO_SUBJECT.test(subject)) return { keep: true, reason: "menciona un pedido" };
  if (PROMO_SUBJECT.test(subject)) return { keep: false, reason: "publicidad" };
  // Asuntos inequívocos de cliente, aunque escriba desde el correo del trabajo o del colegio.
  if (CUSTOMER_SUBJECT.test(subject)) return { keep: true, reason: "consulta de cliente" };
  if (PERSONAL_DOMAINS.has(domain)) {
    // Particular: se queda salvo que sea claramente publicidad.
    return { keep: true, reason: "particular" };
  }
  // Empresas y dominios desconocidos sin pedido real: captación comercial, SEO, proveedores…
  return { keep: false, reason: "empresa/publicidad" };
}

/** Quita la cita del correo anterior ("El ... escribió:", líneas con ">"). */
export function stripQuoted(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*(El|On)\b.{5,200}(escribió|wrote)\s*:\s*$/i.test(line)) break;
    if (/^-{2,}\s*(Mensaje original|Original Message|Forwarded message|Mensaje reenviado)/i.test(line)) break;
    if (/^\s*(De|From):\s.+/i.test(line) && out.length > 0 && /^\s*$/.test(out[out.length - 1] || "")) break;
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface ImportResult {
  scanned: number;
  imported: number;
  newThreads: number;
  skipped: Record<string, number>;
  errors: string[];
}

export async function importInbox(opts: { sinceDays?: number; dryRun?: boolean; log?: (s: string) => void } = {}): Promise<ImportResult> {
  const log = opts.log || (() => {});
  const result: ImportResult = { scanned: 0, imported: 0, newThreads: 0, skipped: {}, errors: [] };
  const cfg = await loadSmtpConfig();
  if (!cfg?.user || !cfg.pass) throw new Error("No hay usuario/contraseña del buzón (configura Email / SMTP).");

  // Por defecto: desde el último correo importado (con margen) o 365 días la primera vez.
  let since: Date;
  if (opts.sinceDays) since = new Date(Date.now() - opts.sinceDays * 86400_000);
  else {
    const last = await prisma.customerThread.findFirst({
      where: { channel: "email" },
      orderBy: { lastMessageAt: "desc" },
      select: { lastMessageAt: true },
    });
    since = last?.lastMessageAt ? new Date(+last.lastMessageAt - 3 * 86400_000) : new Date(Date.now() - 365 * 86400_000);
  }

  const client = new ImapFlow({
    host: IMAP_HOST,
    port: IMAP_PORT,
    secure: IMAP_PORT === 993,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock("INBOX", { readOnly: true });
  try {
    const uids = (await client.search({ since }, { uid: true })) || [];
    log(`Buzón: ${uids.length} correos desde ${since.toISOString().slice(0, 10)}`);
    if (!uids.length) return result;

    const messages: FetchMessageObject[] = [];
    for await (const m of client.fetch(uids, { uid: true, source: true, internalDate: true }, { uid: true })) messages.push(m);

    for (const m of messages) {
      result.scanned++;
      try {
        const mail = await simpleParser(m.source as Buffer);
        const messageId = (mail.messageId || `<uid-${m.uid}@${IMAP_HOST}>`).trim();
        if (await prisma.customerMessage.findUnique({ where: { emailMessageId: messageId }, select: { id: true } })) {
          result.skipped["ya importado"] = (result.skipped["ya importado"] || 0) + 1;
          continue;
        }
        const fromAddr = (mail.from?.value?.[0]?.address || "").toLowerCase();
        const refsHeader = [mail.inReplyTo, ...(Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : [])]
          .filter(Boolean)
          .map((s) => String(s).trim());
        const repliedMsg = refsHeader.length
          ? await prisma.customerMessage.findFirst({
              where: { emailMessageId: { in: refsHeader } },
              select: { threadId: true },
            })
          : null;
        const repliedEmailLog =
          !repliedMsg && refsHeader.length
            ? await prisma.emailLog.findFirst({
                where: { messageId: { in: refsHeader } },
                select: { threadId: true, orderId: true, customerId: true },
              })
            : null;
        if (fromAddr && (await isBlockedSender(prisma, fromAddr))) {
          result.skipped["remitente bloqueado"] = (result.skipped["remitente bloqueado"] || 0) + 1;
          continue;
        }
        const rawText = mail.text || (mail.html ? String(mail.html).replace(/<[^>]+>/g, " ") : "");
        const body = stripQuoted(rawText) || rawText.trim() || "(correo sin texto)";
        const date = new Date(mail.date || m.internalDate || Date.now());
        const subject = (mail.subject || "(sin asunto)").slice(0, 250);

        const resolved = await resolveCustomerAndOrder(prisma, {
          fromEmail: fromAddr,
          subject,
          body: rawText.slice(0, 8000),
        });

        const verdict = classifyEmail(mail, {
          knownCustomer: Boolean(resolved.customerId || repliedEmailLog?.customerId),
          repliesToUs: Boolean(repliedMsg || repliedEmailLog),
          mentionsRealOrder: resolved.matchedByOrderRef || Boolean(repliedEmailLog?.orderId),
        });
        if (!verdict.keep) {
          result.skipped[verdict.reason] = (result.skipped[verdict.reason] || 0) + 1;
          continue;
        }

        log(`  + ${date.toISOString().slice(0, 10)} ${fromAddr} · ${subject} [${verdict.reason}]`);
        if (opts.dryRun) {
          result.imported++;
          continue;
        }

        // Conversación: la del correo al que responde, o una abierta del mismo remitente y asunto, o nueva.
        let threadId = repliedMsg?.threadId ?? repliedEmailLog?.threadId ?? null;
        if (!threadId && repliedEmailLog?.orderId) {
          const orderThread = await prisma.customerThread.findFirst({
            where: { orderId: repliedEmailLog.orderId },
            orderBy: { updatedAt: "desc" },
            select: { id: true },
          });
          threadId = orderThread?.id ?? null;
        }
        if (!threadId) {
          const candidates = await prisma.customerThread.findMany({
            where: { email: fromAddr, channel: "email", createdAt: { gte: new Date(+date - 90 * 86400_000) } },
            select: { id: true, subject: true },
            orderBy: { updatedAt: "desc" },
            take: 10,
          });
          const norm = normalizeSubject(subject);
          threadId = candidates.find((c) => normalizeSubject(c.subject) === norm)?.id ?? null;
        }
        if (!threadId) {
          const thread = await prisma.customerThread.create({
            data: {
              email: fromAddr,
              channel: "email",
              subject,
              status: "open",
              customerId: resolved.customerId,
              orderId: resolved.orderId,
              createdAt: date,
            },
          });
          threadId = thread.id;
          result.newThreads++;
        } else if (resolved.orderId || resolved.customerId) {
          const existingThread = await prisma.customerThread.findUnique({
            where: { id: threadId },
            select: { orderId: true, customerId: true },
          });
          if (existingThread && ((!existingThread.orderId && resolved.orderId) || (!existingThread.customerId && resolved.customerId))) {
            await prisma.customerThread.update({
              where: { id: threadId },
              data: {
                ...(!existingThread.orderId && resolved.orderId ? { orderId: resolved.orderId } : {}),
                ...(!existingThread.customerId && resolved.customerId ? { customerId: resolved.customerId } : {}),
              },
            });
          }
        }

        await prisma.customerMessage.create({
          data: {
            threadId,
            authorType: "CUSTOMER",
            body,
            emailMessageId: messageId,
            fileName: mail.attachments?.length ? mail.attachments.map((a) => a.filename || "adjunto").join(", ").slice(0, 250) : null,
            isRead: false,
            createdAt: date,
          },
        });
        await prisma.customerThread.update({
          where: { id: threadId },
          data: { status: "open", updatedAt: new Date() },
        });
        await touchThread(prisma, threadId);
        result.imported++;
      } catch (err) {
        result.errors.push(`UID ${m.uid}: ${(err as Error).message}`);
      }
    }
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
  return result;
}

/**
 * Mueve a la carpeta Spam del buzón (nunca borra):
 *  - los correos con esos Message-ID (conversaciones que llegaron por email),
 *  - los avisos "Mensaje de un cliente" que PrestaShop envió a info@ con esos remitentes.
 * Devuelve cuántos correos se han movido.
 */
export async function moveToSpamFolder(p: { messageIds: string[]; contactEmails: string[]; dryRun?: boolean }): Promise<{ moved: number; folder: string }> {
  const cfg = await loadSmtpConfig();
  if (!cfg?.user || !cfg.pass) throw new Error("No hay usuario/contraseña del buzón.");
  const client = new ImapFlow({ host: IMAP_HOST, port: IMAP_PORT, secure: IMAP_PORT === 993, auth: { user: cfg.user, pass: cfg.pass }, logger: false });
  await client.connect();
  try {
    const boxes = await client.list();
    const folder = boxes.find((b) => b.specialUse === "\\Junk")?.path || boxes.find((b) => /spam|junk/i.test(b.path))?.path;
    if (!folder) throw new Error("No se encontró la carpeta Spam del buzón.");
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = new Set<number>();
      for (const id of p.messageIds.filter(Boolean)) {
        for (const u of (await client.search({ header: { "message-id": id } }, { uid: true })) || []) uids.add(u);
      }
      for (const email of Array.from(new Set(p.contactEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)))) {
        // Avisos del formulario de contacto de PrestaShop (los envía la propia tienda e incluyen el email del remitente).
        const found = (await client.search({ from: "example.com", body: email }, { uid: true })) || [];
        for (const u of found) uids.add(u);
        // Y lo que haya enviado directamente esa dirección.
        for (const u of (await client.search({ from: email }, { uid: true })) || []) uids.add(u);
      }
      const list = Array.from(uids);
      if (list.length && !p.dryRun) await client.messageMove(list, folder, { uid: true });
      return { moved: list.length, folder };
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
}
