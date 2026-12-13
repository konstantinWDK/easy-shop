import { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { apiJson, audit, hidden, hiddenHandler, ownedByApi, requireCatalogApi } from "@/lib/catalog-integration";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAGIC: { ext: string; test: (b: Buffer) => boolean }[] = [
  { ext: ".webp", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { ext: ".jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: ".png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
];

/**
 * POST multipart: file, legend?, isCover?, replace? ("true" borra antes las imágenes del producto),
 * variant? (JSON [{group, value}]): foto propia de la combinación que tenga esos atributos (no es portada).
 * La imagen de una combinación se guarda en ProductVariant.imageId.
 * El tipo se valida por firma binaria, no por la extensión ni el content-type del cliente.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await requireCatalogApi(req, "images", 120);
  if (denied) return denied;
  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) return hidden();
  if (!(await ownedByApi(productId))) {
    audit(req, "denied-images-not-owned", { productId });
    return hidden();
  }
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size <= 0 || file.size > MAX_FILE_SIZE) {
      return apiJson({ error: "Archivo inválido (máx. 8 MB)." }, 400);
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const kind = MAGIC.find((m) => m.test(buf));
    if (!kind) return apiJson({ error: "Formato no permitido (webp/jpg/png)." }, 400);

    if (String(form.get("replace") || "") === "true") {
      // Borra también los archivos antiguos de este producto (solo los de /api/uploads/products/)
      const old = await prisma.productImage.findMany({ where: { productId }, select: { url: true } });
      await prisma.productImage.deleteMany({ where: { productId } });
      for (const o of old) {
        const m = o.url.match(/^\/api\/uploads\/products\/(p\d+-[a-z0-9-]+\.(?:webp|jpg|png))$/);
        if (m) await fs.rm(path.resolve(process.cwd(), "uploads", "products", m[1]), { force: true }).catch(() => {});
      }
    }
    // ¿Foto de una combinación?
    let variantId: number | null = null;
    const rawVariant = String(form.get("variant") || "");
    if (rawVariant) {
      let wanted: { group: string; value: string }[] = [];
      try {
        wanted = (JSON.parse(rawVariant) as { group?: unknown; value?: unknown }[])
          .map((a) => ({ group: String(a.group || "").trim().toLowerCase(), value: String(a.value || "").trim().toLowerCase() }))
          .filter((a) => a.group && a.value)
          .slice(0, 4);
      } catch {
        return apiJson({ error: "variant no es JSON válido." }, 400);
      }
      if (!wanted.length) return apiJson({ error: "variant vacío." }, 400);
      const variants = await prisma.productVariant.findMany({
        where: { productId },
        select: { id: true, attributes: { select: { attributeValue: { select: { name: true, group: { select: { name: true, publicName: true } } } } } } },
      });
      const hit = variants.find((v) =>
        wanted.every((w) =>
          v.attributes.some(
            (a) =>
              a.attributeValue.name.trim().toLowerCase() === w.value &&
              [a.attributeValue.group.name, a.attributeValue.group.publicName].some((g) => g.trim().toLowerCase() === w.group)
          )
        )
      );
      if (!hit) return apiJson({ error: "No hay ninguna combinación con esos atributos." }, 404);
      variantId = hit.id;
    }
    const count = await prisma.productImage.count({ where: { productId } });
    const isCover = !variantId && (String(form.get("isCover") || "") === "true" || count === 0);
    const legend = String(form.get("legend") || "").slice(0, 255) || null;

    const dir = path.resolve(process.cwd(), "uploads", "products");
    await fs.mkdir(dir, { recursive: true });
    const filename = `p${productId}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${kind.ext}`;
    await fs.writeFile(path.join(dir, filename), buf);

    const image = await prisma.$transaction(async (tx) => {
      if (isCover) await tx.productImage.updateMany({ where: { productId }, data: { isCover: false } });
      return tx.productImage.create({
        data: { productId, url: `/api/uploads/products/${filename}`, legend, position: variantId ? 1000 + count : count + 1, isCover },
      });
    });
    if (variantId) await prisma.productVariant.update({ where: { id: variantId }, data: { imageId: image.id } });
    audit(req, "image", { productId, isCover, bytes: buf.length, variantId });
    return apiJson({ ok: true, imageId: image.id, isCover: image.isCover, variantId });
  } catch (e) {
    console.error("[integrations/catalog images]", e);
    return apiJson({ error: "Error subiendo imagen." }, 500);
  }
}

export const GET = hiddenHandler;
export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
