import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB

const JsonActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add_url"),
    csrfToken: z.string().min(10),
    productId: z.number().int().positive(),
    url: z.string().trim().min(4).max(500),
    isCover: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("set_cover"),
    csrfToken: z.string().min(10),
    productId: z.number().int().positive(),
    imageId: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("delete"),
    csrfToken: z.string().min(10),
    productId: z.number().int().positive(),
    imageId: z.number().int().positive(),
  }),
]);

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-prod-img:${clientIp(req.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    try {
      const form = await req.formData();
      const csrfToken = String(form.get("csrfToken") || "");
      if (!validateAdminCsrf(csrfToken)) {
        return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
      }

      const productId = Number(form.get("productId"));
      const file = form.get("file");
      const setAsCover = String(form.get("isCover") || "") === "true";

      if (!Number.isInteger(productId) || productId <= 0) {
        return NextResponse.json({ error: "Producto inválido." }, { status: 400 });
      }
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No se recibió ningún archivo." }, { status: 400 });
      }
      if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "La imagen debe pesar menos de 8 MB." },
          { status: 400 }
        );
      }

      const rawExt = path.extname(file.name || "").toLowerCase();
      const ext = ALLOWED_EXT.has(rawExt) ? rawExt : ".webp";

      const product = await prisma.product.findUnique({
        where: { id: productId },
        select: { id: true, images: { select: { id: true } } },
      });
      if (!product) {
        return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
      }

      const dir = path.resolve(process.cwd(), "uploads", "products");
      await fs.mkdir(dir, { recursive: true });
      const filename = `p${productId}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(path.join(dir, filename), buf);

      const url = `/api/uploads/products/${filename}`;
      const shouldBeCover = setAsCover || product.images.length === 0;

      const created = await prisma.$transaction(async (tx) => {
        if (shouldBeCover) {
          await tx.productImage.updateMany({
            where: { productId },
            data: { isCover: false },
          });
        }
        return tx.productImage.create({
          data: {
            productId,
            url,
            position: product.images.length + 1,
            isCover: shouldBeCover,
          },
        });
      });

      return NextResponse.json({ ok: true, image: created });
    } catch (e) {
      console.error("[admin/products/images upload]", e);
      return NextResponse.json({ error: "Error subiendo imagen." }, { status: 500 });
    }
  }

  const raw = await req.json().catch(() => null);
  const parsed = JsonActionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  if (!validateAdminCsrf(d.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }

  if (d.action === "add_url") {
    const existingCount = await prisma.productImage.count({
      where: { productId: d.productId },
    });
    const shouldBeCover = Boolean(d.isCover) || existingCount === 0;
    const created = await prisma.$transaction(async (tx) => {
      if (shouldBeCover) {
        await tx.productImage.updateMany({
          where: { productId: d.productId },
          data: { isCover: false },
        });
      }
      return tx.productImage.create({
        data: {
          productId: d.productId,
          url: d.url,
          position: existingCount + 1,
          isCover: shouldBeCover,
        },
      });
    });
    return NextResponse.json({ ok: true, image: created });
  }

  if (d.action === "set_cover") {
    await prisma.$transaction(async (tx) => {
      await tx.productImage.updateMany({
        where: { productId: d.productId },
        data: { isCover: false },
      });
      await tx.productImage.updateMany({
        where: { id: d.imageId, productId: d.productId },
        data: { isCover: true },
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "delete") {
    const target = await prisma.productImage.findFirst({
      where: { id: d.imageId, productId: d.productId },
    });
    if (!target) {
      return NextResponse.json({ error: "Imagen no encontrada." }, { status: 404 });
    }
    await prisma.productImage.delete({ where: { id: target.id } });
    if (target.isCover) {
      const next = await prisma.productImage.findFirst({
        where: { productId: d.productId },
        orderBy: { position: "asc" },
      });
      if (next) {
        await prisma.productImage.update({
          where: { id: next.id },
          data: { isCover: true },
        });
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no soportada." }, { status: 400 });
}
