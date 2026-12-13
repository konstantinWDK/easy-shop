import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validateRequestCsrf } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { sendMail, getSiteUrl } from "@/lib/mailer";
import crypto from "crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { resolveCustomerAndOrder } from "@/lib/support";
import { scoreContactMessage } from "@/lib/spam";

const ContactSchema = z.object({
  csrfToken: z.string().min(10),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(5000),
  website: z.string().max(200).optional(),
  startedAt: z.number().optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(ip, 3, 60_000)) {
    return NextResponse.json(
      { error: "Demasiados mensajes. Inténtalo en un minuto." },
      { status: 429 }
    );
  }

  const parsed = ContactSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  if (!validateRequestCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "Sesión expirada, recarga la página." }, { status: 403 });
  }

  const { name, email, subject, message, website, startedAt } = parsed.data;
  const emailLower = email.toLowerCase();

  // Honeypot o envío demasiado rápido (< 2 s): descartar en silencio sin crear hilo ni enviar email.
  if ((website && website.trim().length > 0) || (startedAt && Date.now() - startedAt < 2000)) {
    console.warn(`[contact-spam-bot] honeypot/timing ip=${ip} email=${emailLower}`);
    return NextResponse.json({ ok: true });
  }

  const resolved = await resolveCustomerAndOrder(prisma, {
    fromEmail: emailLower,
    subject,
    body: message,
  });

  const verdict = scoreContactMessage({
    email: emailLower,
    name,
    subject,
    body: message,
    hasCustomerOrOrder: Boolean(resolved.customerId || resolved.orderId),
  });
  if (verdict.spam) {
    console.warn(`[contact-spam-blocked] ip=${ip} email=${emailLower} score=${verdict.score} reasons=${verdict.reasons.join(",")}`);
    return NextResponse.json({ ok: true });
  }

  const token = crypto.randomBytes(20).toString("hex");

  const thread = await prisma.customerThread.create({
    data: {
      customerId: resolved.customerId,
      orderId: resolved.orderId,
      email: emailLower,
      channel: "web",
      subject,
      token,
      status: "open",
      lastAuthorType: "CUSTOMER",
      lastMessageAt: new Date(),
      messages: {
        create: {
          authorType: "CUSTOMER",
          body: message,
          ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
          userAgent: req.headers.get("user-agent")?.slice(0, 500) || null,
        },
      },
    },
  });

  const siteUrl = getSiteUrl();
  const adminPath = process.env.ADMIN_BASE_PATH || "/admin";

  await sendMail({
    to: process.env.CONTACT_EMAIL || "info@example.com",
    subject: `[Contacto] ${subject}`,
    html: [
      `<p><strong>Nuevo mensaje de contacto</strong></p>`,
      `<p><strong>Nombre:</strong> ${escapeHtml(name)}<br>`,
      `<strong>Email:</strong> ${escapeHtml(emailLower)}<br>`,
      `<strong>Asunto:</strong> ${escapeHtml(subject)}</p>`,
      `<p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
      `<hr>`,
      `<p><a href="${siteUrl}${adminPath}/crm/${thread.id}">Ver en el panel</a></p>`,
    ].join("\n"),
    text: `Nuevo mensaje de contacto\n\nNombre: ${name}\nEmail: ${emailLower}\nAsunto: ${subject}\n\n${message}`,
    replyTo: emailLower,
    log: { kind: "other", customerId: resolved.customerId, orderId: resolved.orderId, threadId: thread.id },
  });

  return NextResponse.json({ ok: true });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
