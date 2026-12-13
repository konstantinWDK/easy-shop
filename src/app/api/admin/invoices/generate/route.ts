import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { withInvoiceNumber } from "@/lib/invoice";

const GenerateSchema = z.object({
  csrfToken: z.string().min(10),
  orderId: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
  if (!checkRateLimit(`admin-invoice:${clientIp}`, 30, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }

  const session = requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const parsed = GenerateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    if (!validateAdminCsrf(parsed.data.csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }

    const order = await prisma.order.findUnique({
      where: { id: parsed.data.orderId },
      include: { invoices: { select: { id: true, number: true } } },
    });
    if (!order) {
      return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
    }

    const existing = order.invoices[0];
    if (existing) {
      return NextResponse.json({
        ok: true,
        alreadyExists: true,
        invoiceId: existing.id,
        invoiceNumber: existing.number,
      });
    }

    const invoice = await withInvoiceNumber(prisma, async (tx, invoiceNumber) => {
      const created = await tx.invoice.create({
        data: {
          orderId: order.id,
          number: invoiceNumber,
          deliveryNumber: order.deliveryNumber,
          totalDiscountTaxExcl: order.totalDiscountsTaxExcl,
          totalDiscountTaxIncl: order.totalDiscountsTaxIncl,
          totalPaidTaxExcl: order.totalPaidTaxExcl,
          totalPaidTaxIncl: order.totalPaidTaxIncl,
          totalProducts: order.totalProducts,
          totalProductsWt: order.totalProductsWt,
          totalShippingTaxExcl: order.totalShippingTaxExcl,
          totalShippingTaxIncl: order.totalShippingTaxIncl,
          issuedAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { invoiceNumber, invoiceDate: new Date() },
      });
      return created;
    });

    return NextResponse.json({ ok: true, invoiceId: invoice.id, invoiceNumber: invoice.number });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "Ese número de factura ya existe. Reintenta." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Error generando la factura." }, { status: 500 });
  }
}
