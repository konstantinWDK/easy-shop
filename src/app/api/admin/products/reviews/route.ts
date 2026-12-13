import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { clientIp } from "@/lib/payments/checkout";
import { deleteReviewImage, reviewImages } from "@/lib/review-images";

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    id: z.number().int().positive(),
    author: z.string().trim().min(1).max(60),
    rating: z.number().int().min(1).max(5),
    text: z.string().trim().max(3000),
    active: z.boolean(),
  }),
  z.object({ action: z.literal("remove_image"), id: z.number().int().positive(), url: z.string().max(300) }),
  z.object({ action: z.literal("delete"), id: z.number().int().positive() }),
]);

/** Opiniones del producto en el admin: editar, ocultar/mostrar, quitar una foto o borrar. */
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-reviews:${clientIp(req.headers)}`, 120, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const raw = await req.json().catch(() => null);
  if (!raw || !validateAdminCsrf(raw.csrfToken)) return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Revisa los datos." }, { status: 400 });
  const d = parsed.data;

  const review = await prisma.productReview.findFirst({ where: { id: d.id, deleted: false } });
  if (!review) return NextResponse.json({ error: "Opinión no encontrada." }, { status: 404 });

  if (d.action === "update") {
    await prisma.productReview.update({ where: { id: d.id }, data: { author: d.author, rating: d.rating, text: d.text, active: d.active } });
    return NextResponse.json({ ok: true });
  }
  if (d.action === "remove_image") {
    const imgs = reviewImages(review.images);
    if (!imgs.includes(d.url)) return NextResponse.json({ error: "Foto no encontrada." }, { status: 404 });
    const rest = imgs.filter((u) => u !== d.url);
    await deleteReviewImage(d.url);
    // Sin fotos no tiene sentido: se oculta
    await prisma.productReview.update({ where: { id: d.id }, data: { images: rest, ...(rest.length ? {} : { active: false }) } });
    return NextResponse.json({ ok: true, images: rest });
  }
  // delete: se borran las fotos y se marca como borrada (así no vuelve en la próxima importación)
  for (const u of reviewImages(review.images)) await deleteReviewImage(u);
  await prisma.productReview.update({ where: { id: d.id }, data: { deleted: true, active: false, images: [], text: "" } });
  return NextResponse.json({ ok: true });
}
