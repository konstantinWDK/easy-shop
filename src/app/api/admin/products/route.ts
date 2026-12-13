import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";

const ProductUpdateSchema = z.object({
  csrfToken: z.string().min(10),
  id: z.number().int().positive().optional(),
  name: z.string().min(2).max(200),
  slug: z.string().min(2).max(200).optional(),
  sku: z.string().max(64).optional(),
  ean13: z.string().max(13).optional(),
  price: z.number().nonnegative(),
  wholesalePrice: z.number().nonnegative().optional(),
  taxRate: z.number().min(0).max(50).optional(),
  stock: z.number().int(),
  minimalQuantity: z.number().int().min(1).optional(),
  weight: z.number().nonnegative().optional(),
  active: z.boolean(),
  onSale: z.boolean().optional(),
  shortDescription: z.string().max(5000).optional(),
  description: z.string().max(30000).optional(),
  metaTitle: z.string().max(255).optional(),
  metaDescription: z.string().max(500).optional(),
  defaultCategoryId: z.number().int().positive().optional(),
  brandId: z.number().int().positive().nullable().optional(),
  characterNames: z.array(z.string().min(1).max(80)).optional(),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-prod:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = ProductUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos de producto inválidos." }, { status: 400 });
    }

    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const {
      id,
      name,
      slug,
      sku,
      ean13,
      price,
      wholesalePrice,
      taxRate,
      stock,
      minimalQuantity,
      weight,
      active,
      onSale,
      shortDescription,
      description,
      metaTitle,
      metaDescription,
      defaultCategoryId,
      brandId,
      characterNames,
    } = parsed.data;

    const cleanSlug = (slug || name)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    let productId = id;

    if (productId) {
      const updated = await prisma.product.update({
        where: { id: productId },
        data: {
          name,
          slug: cleanSlug,
          sku: sku || null,
          ean13: ean13 || null,
          price,
          wholesalePrice: wholesalePrice ?? 0,
          taxRate: taxRate ?? 21,
          stock,
          minimalQuantity: minimalQuantity ?? 1,
          weight: weight ?? 0,
          active,
          onSale: Boolean(onSale),
          shortDescription: shortDescription || null,
          description: description || null,
          metaTitle: metaTitle || null,
          metaDescription: metaDescription || null,
          defaultCategoryId: defaultCategoryId || null,
          brandId: brandId || null,
        },
      });
      productId = updated.id;
    } else {
      const created = await prisma.product.create({
        data: {
          name,
          slug: `${cleanSlug}-${Date.now()}`,
          sku: sku || null,
          ean13: ean13 || null,
          price,
          wholesalePrice: wholesalePrice ?? 0,
          taxRate: taxRate ?? 21,
          stock,
          minimalQuantity: minimalQuantity ?? 1,
          weight: weight ?? 0,
          active,
          onSale: Boolean(onSale),
          shortDescription: shortDescription || null,
          description: description || null,
          metaTitle: metaTitle || null,
          metaDescription: metaDescription || null,
          defaultCategoryId: defaultCategoryId || null,
          brandId: brandId || null,
        },
      });
      productId = created.id;
    }

    // Si se envían Personajes, sincronizarlos con el grupo de atributos "Personaje" (legacyId = 5)
    if (characterNames && Array.isArray(characterNames)) {
      let charGroup = await prisma.attributeGroup.findFirst({
        where: {
          OR: [{ legacyId: 5 }, { name: { equals: "Personaje", mode: "insensitive" } }],
        },
      });
      if (!charGroup) {
        charGroup = await prisma.attributeGroup.create({
          data: { legacyId: 5, name: "Personaje", publicName: "Personaje", position: 1 },
        });
      }

      for (const rawCharName of characterNames) {
        const trimmed = rawCharName.trim();
        if (!trimmed) continue;

        let attrVal = await prisma.attributeValue.findFirst({
          where: {
            groupId: charGroup.id,
            name: { equals: trimmed, mode: "insensitive" },
          },
        });
        if (!attrVal) {
          attrVal = await prisma.attributeValue.create({
            data: {
              groupId: charGroup.id,
              name: trimmed,
              position: 0,
            },
          });
        }

        // Verificar si el producto ya tiene una variante con este personaje
        const existingVariant = await prisma.productVariant.findFirst({
          where: {
            productId,
            attributes: {
              some: { attributeValueId: attrVal.id },
            },
          },
        });

        if (!existingVariant) {
          const newVar = await prisma.productVariant.create({
            data: {
              productId,
              sku: sku ? `${sku}-${trimmed.slice(0, 6).toUpperCase()}` : null,
              priceImpact: 0,
              stock: Math.max(0, stock),
              isDefault: false,
            },
          });
          await prisma.productVariantAttribute.create({
            data: {
              variantId: newVar.id,
              attributeValueId: attrVal.id,
            },
          });
        }
      }
    }

    return NextResponse.json({ ok: true, productId });
  } catch {
    return NextResponse.json({ error: "Error guardando producto." }, { status: 500 });
  }
}

const DeleteSchema = z.object({
  csrfToken: z.string().min(10),
  id: z.number().int().positive(),
});

export async function DELETE(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-prod-del:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = DeleteSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "ID de producto inválido." }, { status: 400 });
    }
    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    await prisma.product.delete({ where: { id: parsed.data.id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No se pudo borrar el producto." },
      { status: 500 }
    );
  }
}
