import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiJson, audit, hidden, hiddenHandler, ownedByApi, requireCatalogApi } from "@/lib/catalog-integration";
import { REVIEW_IMAGE_MAX, saveReviewImage } from "@/lib/review-images";

export const dynamic = "force-dynamic";

const ReviewSchema = z.object({
  sourceId: z.string().trim().min(1).max(64),
  source: z.string().trim().max(32).default("proveedor"),
  author: z.string().trim().min(1).max(60),
  country: z.string().trim().max(8).optional(),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().max(3000).default(""),
  variantLabel: z.string().trim().max(120).optional(),
  reviewedAt: z.string().datetime().optional(),
});

/**
 * POST multipart: review (JSON) + images (1-6 fotos). Solo se importan opiniones CON fotos.
 * Idempotente por sourceId: si ya existe (aunque la hayas editado o borrado en el admin) no se toca.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await requireCatalogApi(req, "reviews", 120);
  if (denied) return denied;
  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) return hidden();
  if (!(await ownedByApi(productId))) {
    audit(req, "denied-reviews-not-owned", { productId });
    return hidden();
  }
  try {
    const form = await req.formData();
    let raw: unknown = null;
    try {
      raw = JSON.parse(String(form.get("review") || "null"));
    } catch {
      return apiJson({ error: "review no es JSON válido." }, 400);
    }
    const parsed = ReviewSchema.safeParse(raw);
    if (!parsed.success) return apiJson({ error: "Datos inválidos.", issues: parsed.error.flatten() }, 400);
    const d = parsed.data;
    const existing = await prisma.productReview.findUnique({ where: { productId_sourceId: { productId, sourceId: d.sourceId } }, select: { id: true } });
    if (existing) return apiJson({ ok: true, reviewId: existing.id, existed: true });

    const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0 && f.size <= REVIEW_IMAGE_MAX).slice(0, 6);
    const urls: string[] = [];
    for (const f of files) {
      const url = await saveReviewImage(productId, Buffer.from(await f.arrayBuffer()));
      if (url) urls.push(url);
    }
    if (!urls.length) return apiJson({ error: "Solo se importan opiniones con fotos (ninguna válida)." }, 400);
    const review = await prisma.productReview.create({
      data: {
        productId,
        sourceId: d.sourceId,
        source: d.source,
        author: d.author,
        country: d.country || null,
        rating: d.rating,
        text: d.text,
        variantLabel: d.variantLabel || null,
        reviewedAt: d.reviewedAt ? new Date(d.reviewedAt) : null,
        images: urls,
      },
      select: { id: true },
    });
    audit(req, "review", { productId, reviewId: review.id, fotos: urls.length });
    return apiJson({ ok: true, reviewId: review.id, existed: false });
  } catch (e) {
    console.error("[integrations/catalog reviews]", e);
    return apiJson({ error: "Error guardando la opinión." }, 500);
  }
}

export const GET = hiddenHandler;
export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
