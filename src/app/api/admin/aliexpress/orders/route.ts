import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import {
  getAeConfig,
  listOrders,
  getTracking,
  getOrderDetail,
  getProductDetail,
  extractAliExpressProductId,
  createAliExpressOrderFromStore,
  calculateAliExpressOrderCost,
} from "@/lib/aliexpress";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { fillTemplate, orderVars, renderTemplatedEmail } from "@/lib/order-templates";
import { orderStatusEmail } from "@/lib/email-templates";
import { touchThread } from "@/lib/support";

const AE_STATUS_LABELS: Record<string, string> = {
  PLACE_ORDER_SUCCESS: "Pedido realizado (pendiente de pago/procesamiento)",
  IN_CANCEL: "En cancelación",
  WAIT_SELLER_SEND_GOODS: "Esperando que el vendedor envíe el paquete",
  SELLER_PART_SEND_GOODS: "Enviado parcialmente por el vendedor",
  WAIT_BUYER_ACCEPT_GOODS: "Enviado por el vendedor (en tránsito)",
  FUND_PROCESSING: "Procesando pago",
  FINISH: "Entregado / Completado",
  IN_ISSUE: "En disputa",
  IN_FROZEN: "Congelado",
  WAIT_SELLER_EXAMINE_MONEY: "Verificando pago",
  RISK_CONTROL: "En control de riesgo",
};

/**
 * Extrae uno o varios IDs de pedido de AliExpress aunque el usuario pegue la URL completa
 * (ej: https://www.aliexpress.com/p/order/detail.html?orderId=3077977009455126).
 */
function normalizeAliOrderIds(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  const urlMatches = Array.from(text.matchAll(/orderId=(\d{10,24})/gi)).map((m) => m[1]);
  if (urlMatches.length > 0) {
    return Array.from(new Set(urlMatches)).join(", ");
  }
  const numMatches = Array.from(text.matchAll(/\b(\d{10,24})\b/g)).map((m) => m[1]);
  if (numMatches.length > 0) {
    return Array.from(new Set(numMatches)).join(", ");
  }
  return text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
}

const ListSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("list"),
  page: z.number().int().min(1).default(1),
  status: z.string().max(32).optional(),
});

const LinkSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("link"),
  orderId: z.number().int().positive(),
  aliOrderId: z.string().min(1).max(500),
  trackingId: z.string().max(128).optional(),
  carrierName: z.string().max(64).optional(),
});

const SyncTrackingSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("sync_tracking"),
  orderId: z.number().int().positive(),
  aliOrderId: z.string().max(500).optional(),
});

const SyncAllSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("sync_all"),
});

const ReplaceOrderSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("replace_order"),
  orderId: z.number().int().positive(),
  newAliOrderId: z.string().min(1).max(500),
  reason: z.string().max(500).optional(),
  notifyAgents: z.boolean().optional().default(true),
});

const PreviewProductSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("preview_product"),
  url: z.string().min(4).max(1000),
});

const ProductSelectionSchema = z.object({
  url: z.string().min(4).max(1000),
  selections: z
    .array(z.object({ skuAttr: z.string().min(1).max(256), quantity: z.number().int().min(1).max(999) }))
    .min(1)
    .max(50),
});

const CalculateCostSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("calculate_cost"),
  country: z.string().min(2).max(4).optional().default("ES"),
  products: z.array(ProductSelectionSchema).min(1).max(20),
});

const PlaceOrderSchema = z.object({
  csrfToken: z.string().min(10),
  action: z.literal("place_order"),
  orderId: z.number().int().positive(),
  customUrl: z.string().max(1000).optional(),
  skuAttr: z.string().max(256).optional(),
  selections: z
    .array(z.object({ skuAttr: z.string().min(1).max(256), quantity: z.number().int().min(1).max(999) }))
    .max(50)
    .optional(),
  products: z.array(ProductSelectionSchema).max(20).optional(),
  addressOverride: z
    .object({
      contact_person: z.string().max(128).optional(),
      mobile_no: z.string().max(32).optional(),
      address: z.string().max(256).optional(),
      address2: z.string().max(256).optional(),
      zip: z.string().max(20).optional(),
      city: z.string().max(100).optional(),
      province: z.string().max(100).optional(),
      cpf: z.string().max(32).optional(),
    })
    .optional(),
});

export async function syncOrderTrackingWithAliExpress(orderId: number, rawAliOrderId?: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      reference: true,
      stateId: true,
      supplierOrderId: true,
      shippingNumber: true,
      autoTrackingNotify: true,
      trackingNotifiedAt: true,
      totalPaidTaxIncl: true,
      paymentMethod: true,
      createdAt: true,
      customer: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });
  if (!order) {
    return { ok: false as const, status: 404, error: "Pedido de la tienda no encontrado." };
  }

  const normalizedIds = normalizeAliOrderIds(rawAliOrderId || order.supplierOrderId || "");
  if (!normalizedIds) {
    return { ok: false as const, status: 400, error: "Indica primero el ID del pedido de AliExpress." };
  }

  // Guardamos siempre la vinculación del ID de AliExpress en el pedido de la tienda
  await prisma.order.update({
    where: { id: order.id },
    data: {
      supplierOrderId: normalizedIds,
      supplierSource: "aliexpress",
    },
  });

  const cfg = await getAeConfig();
  if (!cfg) {
    return {
      ok: true as const,
      connected: true,
      hasTracking: false,
      aliOrderId: normalizedIds,
      orderStatus: null,
      statusLabel: "Conectado (API pendiente de configurar)",
      productName: null,
      latestEvent: null,
      tracking: null,
      message: `Pedido vinculado a AliExpress (${normalizedIds}).`,
    };
  }

  const aeIds = normalizedIds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const trackingIds: string[] = [];
  const carriers: string[] = [];
  const statuses: string[] = [];
  const events: string[] = [];
  let firstUrl = "";
  let firstProductName = "";

  for (const aeId of aeIds) {
    const detail = await getOrderDetail(cfg, aeId).catch(() => null);
    if (detail?.orderStatus && detail.orderStatus !== "UNKNOWN") {
      statuses.push(detail.orderStatus);
    }
    if (!firstProductName && detail?.productName) {
      firstProductName = detail.productName;
    }
    let tr = await getTracking(cfg, aeId).catch(() => null);
    if (!tr?.trackingId && detail?.trackingId) {
      tr = {
        trackingId: detail.trackingId,
        carrierName: detail.carrierName || "Cainiao",
        trackingUrl: `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(detail.trackingId)}&otherMailNoList=`,
        latestEvent: undefined,
      };
    }
    if (tr?.trackingId) {
      if (!trackingIds.includes(tr.trackingId)) trackingIds.push(tr.trackingId);
      if (tr.carrierName && !carriers.includes(tr.carrierName)) carriers.push(tr.carrierName);
      if (!firstUrl && tr.trackingUrl) firstUrl = tr.trackingUrl;
      if ((tr as any).latestEvent) events.push((tr as any).latestEvent);
    }
  }

  const mainStatus = statuses[0] || null;
  const statusLabel = mainStatus ? AE_STATUS_LABELS[mainStatus] || mainStatus : "Conectado en AliExpress";

  // Estados que confirman que el pedido está pagado en AliExpress y en fase de preparación / envío
  const isPaidOnAli = statuses.some((s) =>
    ["WAIT_SELLER_SEND_GOODS", "SELLER_PART_SEND_GOODS", "WAIT_BUYER_ACCEPT_GOODS", "FINISH"].includes(s)
  );

  let transitionedToPreparing = false;
  let transitionedToShipped = false;
  let autoEmailSent = false;
  let nextStateId = order.stateId;

  // CASO 1: Aún no hay código de tracking en AliExpress
  if (trackingIds.length === 0) {
    // Si la automatización está activa y el pedido ya está pagado en AliExpress:
    // Pasa a «Preparación en curso» (stateId = 3) si aún no está en preparación (3), enviado (4) o finalizado.
    if (
      order.autoTrackingNotify &&
      isPaidOnAli &&
      order.stateId !== 3 &&
      order.stateId !== 4 &&
      order.stateId !== 5 &&
      order.stateId !== 6 &&
      order.stateId !== 7
    ) {
      await prisma.order.update({
        where: { id: order.id },
        data: { stateId: 3 },
      });
      await prisma.orderHistory.create({
        data: { orderId: order.id, stateId: 3, employeeId: null },
      });
      transitionedToPreparing = true;
      nextStateId = 3;
    }

    return {
      ok: true as const,
      connected: true,
      hasTracking: false,
      aliOrderId: normalizedIds,
      orderStatus: mainStatus,
      statusLabel,
      productName: firstProductName || null,
      latestEvent: null,
      tracking: null,
      transitionedToPreparing,
      nextStateId,
      message: transitionedToPreparing
        ? `✓ Pedido pagado en AliExpress (${statusLabel}). Estado del pedido actualizado automáticamente a «Preparación en curso». (Aún sin nº de tracking asignado).`
        : `✓ Pedido conectado con AliExpress (${normalizedIds}). Estado actual: ${statusLabel}. Aún no tiene código de seguimiento asignado por el vendedor.`,
    };
  }

  // CASO 2: Sí hay código de seguimiento disponible en AliExpress
  const combinedTracking = trackingIds.join(", ");
  const combinedCarrier = carriers.join(", ") || "Cainiao";
  const trackingUrl =
    trackingIds.length === 1 && firstUrl
      ? firstUrl
      : `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(trackingIds.join(","))}&otherMailNoList=`;

  const finalShippingNumber = order.shippingNumber?.trim() ? order.shippingNumber : trackingIds[0];

  // Actualizamos datos de seguimiento en la ficha del pedido
  await prisma.order.update({
    where: { id: order.id },
    data: {
      supplierOrderId: normalizedIds,
      supplierSource: "aliexpress",
      supplierTrackingNumber: combinedTracking,
      supplierCarrier: combinedCarrier,
      supplierTrackingUrl: trackingUrl,
      shippingNumber: finalShippingNumber,
    },
  });

  let notifiedAt = order.trackingNotifiedAt;

  // Si la automatización está activa y todavía NO se ha notificado el tracking al cliente:
  if (order.autoTrackingNotify && !order.trackingNotifiedAt) {
    const shippedState = await prisma.orderState.findUnique({
      where: { id: 4 },
      select: { id: true, name: true, emailSubject: true, emailBody: true },
    });

    const now = new Date();
    await prisma.order.update({
      where: { id: order.id },
      data: {
        stateId: 4,
        trackingNotifiedAt: now,
      },
    });
    await prisma.orderHistory.create({
      data: { orderId: order.id, stateId: 4, employeeId: null },
    });
    transitionedToShipped = true;
    nextStateId = 4;
    notifiedAt = now;

    // Enviar email con el enlace de seguimiento al cliente
    if (order.customer?.email) {
      const vars = orderVars({
        ...order,
        shippingNumber: finalShippingNumber,
        supplierTrackingUrl: trackingUrl,
        state: shippedState || { name: "Enviado" },
      } as any);

      const mail = shippedState?.emailBody
        ? renderTemplatedEmail({
            subject: fillTemplate(shippedState.emailSubject || `{shop_name}: Enviado – pedido {order_name}`, vars),
            body: fillTemplate(shippedState.emailBody, vars),
          })
        : orderStatusEmail({
            firstName: order.customer.firstName,
            reference: order.reference,
            stateName: "Enviado",
            shippingNumber: finalShippingNumber,
          });

      const existingThread = await prisma.customerThread.findFirst({
        where: { orderId: order.id },
        orderBy: { updatedAt: "desc" },
        select: { id: true },
      });
      const thread =
        existingThread ??
        (await prisma.customerThread.create({
          data: {
            orderId: order.id,
            customerId: order.customer.id,
            email: order.customer.email,
            status: "pending1",
            subject: mail.subject,
          },
          select: { id: true },
        }));

      const mailRes = await sendMail({
        to: order.customer.email,
        ...mail,
        log: { kind: "order_state", orderId: order.id, customerId: order.customer.id, threadId: thread.id },
      });
      autoEmailSent = mailRes.ok;

      await prisma.customerMessage.create({
        data: {
          threadId: thread.id,
          employeeId: null,
          authorType: "STAFF",
          body: mail.text,
          emailMessageId: mailRes.messageId || null,
          isRead: true,
        },
      });
    }
  }

  let finalMessage = `✓ Pedido conectado (${normalizedIds}) y seguimiento sincronizado: ${combinedTracking} (${combinedCarrier}).`;
  if (transitionedToShipped) {
    finalMessage = `✓ Seguimiento obtenido de AliExpress (${combinedTracking}). ¡Pedido pasado automáticamente a «Enviado» y email con tracking ${autoEmailSent ? "enviado con éxito al cliente ✓" : "generado"}!`;
  }

  return {
    ok: true as const,
    connected: true,
    hasTracking: true,
    aliOrderId: normalizedIds,
    orderStatus: mainStatus,
    statusLabel,
    productName: firstProductName || null,
    latestEvent: events[0] || null,
    transitionedToShipped,
    nextStateId,
    trackingNotifiedAt: notifiedAt ? notifiedAt.toISOString() : null,
    tracking: {
      trackingId: combinedTracking,
      firstTrackingId: trackingIds[0],
      carrierName: combinedCarrier,
      trackingUrl,
    },
    message: finalMessage,
  };
}

export async function POST(req: NextRequest) {
  const session = requireAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const raw = await req.json().catch(() => null);
  if (!raw?.csrfToken || !validateAdminCsrf(raw.csrfToken)) {
    return NextResponse.json({ error: "CSRF inválido." }, { status: 403 });
  }

  const action = raw?.action;

  if (action === "list") {
    const parsed = ListSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    const cfg = await getAeConfig();
    if (!cfg) return NextResponse.json({ error: "AliExpress no está configurado. Ve a Ajustes → AliExpress." }, { status: 400 });

    try {
      const result = await listOrders(cfg, { page: parsed.data.page, status: parsed.data.status || undefined });

      const aliIds = result.orders.map((o) => o.orderId);
      const linked = await prisma.order.findMany({
        where: {
          OR: aliIds.length
            ? aliIds.map((id) => ({ supplierOrderId: { contains: id } }))
            : [{ id: -1 }],
        },
        select: { id: true, reference: true, supplierOrderId: true, shippingNumber: true },
      });

      return NextResponse.json({
        orders: result.orders.map((o) => {
          const hit = linked.find((l) =>
            (l.supplierOrderId || "")
              .split(",")
              .map((s) => s.trim())
              .includes(o.orderId)
          );
          return {
            ...o,
            linkedOrder: hit ? { id: hit.id, reference: hit.reference } : null,
          };
        }),
        total: result.total,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error desconocido";
      return NextResponse.json({ error: `Error de AliExpress: ${msg}` }, { status: 502 });
    }
  }

  if (action === "link") {
    const parsed = LinkSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    try {
      const res = await syncOrderTrackingWithAliExpress(parsed.data.orderId, parsed.data.aliOrderId);
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
      return NextResponse.json(res);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Error vinculando el pedido con AliExpress." },
        { status: 502 }
      );
    }
  }

  if (action === "preview_product") {
    const parsed = PreviewProductSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "URL inválida." }, { status: 400 });

    const productId = extractAliExpressProductId(parsed.data.url);
    if (!productId) {
      return NextResponse.json(
        { error: "No se encontró un ID de producto válido en ese enlace de AliExpress." },
        { status: 400 }
      );
    }

    const cfg = await getAeConfig();
    if (!cfg) return NextResponse.json({ error: "AliExpress no configurado." }, { status: 400 });

    try {
      const detail = await getProductDetail(cfg, productId, "ES", "EUR");
      return NextResponse.json({
        ok: true,
        product: {
          id: detail.id,
          title: detail.title,
          price: detail.price,
          stock: detail.stock,
          available: detail.available,
          image: detail.images[0] || null,
          variants: detail.variants,
        },
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No se pudo consultar el producto en AliExpress." },
        { status: 502 }
      );
    }
  }

  if (action === "calculate_cost") {
    const parsed = CalculateCostSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Selecciona al menos un producto y una opción." }, { status: 400 });

    const cfg = await getAeConfig();
    if (!cfg) return NextResponse.json({ error: "AliExpress no configurado." }, { status: 400 });

    try {
      const estimate = await calculateAliExpressOrderCost(
        cfg,
        parsed.data.products,
        parsed.data.country || "ES"
      );
      return NextResponse.json({ ok: true, estimate });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No se pudo calcular el coste en AliExpress." },
        { status: 502 }
      );
    }
  }

  if (action === "place_order") {
    const parsed = PlaceOrderSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    const cfg = await getAeConfig();
    if (!cfg) return NextResponse.json({ error: "AliExpress no configurado." }, { status: 400 });

    try {
      const out = await createAliExpressOrderFromStore(cfg, parsed.data.orderId, {
        customUrl: parsed.data.customUrl,
        skuAttr: parsed.data.skuAttr,
        selections: parsed.data.selections,
        products: parsed.data.products,
        addressOverride: parsed.data.addressOverride,
      });
      return NextResponse.json({
        ok: true,
        aliOrderIds: out.aliOrderIds,
        supplierOrderId: out.combinedIds,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No se pudo crear el pedido en AliExpress." },
        { status: 502 }
      );
    }
  }

  if (action === "replace_order") {
    const parsed = ReplaceOrderSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    const order = await prisma.order.findUnique({
      where: { id: parsed.data.orderId },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        threads: { orderBy: { updatedAt: "desc" }, take: 1 },
      },
    });
    if (!order) return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });

    const oldAliOrderId = (order.supplierOrderId || "").trim();
    const oldCarrier = order.supplierCarrier || null;
    const oldTracking = order.supplierTrackingNumber || order.shippingNumber || null;
    const oldUrl = order.supplierTrackingUrl || null;
    const reason = (parsed.data.reason || "").trim() || "Pedido anterior extraviado / perdido en tránsito";
    const normalizedNewId = normalizeAliOrderIds(parsed.data.newAliOrderId);
    if (!normalizedNewId) {
      return NextResponse.json({ error: "El nuevo ID de pedido de AliExpress no es válido." }, { status: 400 });
    }

    let replacedList: Array<{
      supplierOrderId: string;
      supplierCarrier?: string | null;
      supplierTrackingNumber?: string | null;
      supplierTrackingUrl?: string | null;
      reason?: string;
      replacedAt: string;
    }> = [];

    try {
      if (order.supplierSource && order.supplierSource.startsWith("{")) {
        const s = JSON.parse(order.supplierSource);
        if (Array.isArray(s.replaced)) replacedList = s.replaced;
      }
    } catch {
      // ignore
    }

    if (oldAliOrderId) {
      replacedList.unshift({
        supplierOrderId: oldAliOrderId,
        supplierCarrier: oldCarrier,
        supplierTrackingNumber: oldTracking,
        supplierTrackingUrl: oldUrl,
        reason,
        replacedAt: new Date().toISOString(),
      });
    }

    const newSupplierSource = JSON.stringify({
      source: "aliexpress",
      replaced: replacedList,
    });

    // Guardar el nuevo pedido y limpiar tracking anterior para asignar el nuevo
    await prisma.order.update({
      where: { id: order.id },
      data: {
        supplierOrderId: normalizedNewId,
        supplierCarrier: null,
        supplierTrackingNumber: null,
        supplierTrackingUrl: null,
        shippingNumber: null,
        supplierSource: newSupplierSource,
        trackingNotifiedAt: null,
      },
    });

    // Crear nota interna para agentes de soporte en el CRM
    if (parsed.data.notifyAgents && (order.customer?.email || order.threads[0])) {
      const thread =
        order.threads[0] ??
        (order.customer
          ? await prisma.customerThread.create({
              data: {
                orderId: order.id,
                customerId: order.customer.id,
                email: order.customer.email,
                status: "open",
                subject: `Pedido ${order.reference}`,
              },
            })
          : null);

      if (thread) {
        await prisma.customerMessage.create({
          data: {
            threadId: thread.id,
            employeeId: Number.isFinite(Number(session.sub)) ? Number(session.sub) : null,
            authorType: "STAFF",
            isPrivate: true,
            isRead: true,
            body: `🔒 [INCIDENCIA LOGÍSTICA · PEDIDO REEMPLAZADO]
Se ha emitido un nuevo pedido a proveedor para esta orden porque el anterior se dio por extraviado o cancelado.
- Pedido proveedor anterior: ${oldAliOrderId || "N/A"}${oldTracking ? ` (tracking anterior cancelado: ${oldTracking})` : ""} [CANCELADO / EXTRAVIADO]
- Nuevo pedido proveedor: ${normalizedNewId} [ACTIVO]
- Motivo: ${reason}
📌 Indicación para agentes de soporte: Si el cliente pregunta por el estado o retraso de su paquete, confirmar que su envío se encuentra en curso hacia su domicilio con la nueva expedición sin mencionar AliExpress ni proveedores externos.`,
          },
        });
        await touchThread(prisma, thread.id);
      }
    }

    // Historial del pedido
    await prisma.orderHistory.create({
      data: {
        orderId: order.id,
        stateId: order.stateId,
        employeeId: Number.isFinite(Number(session.sub)) ? Number(session.sub) : null,
        note: `🔄 Reemplazo de proveedor: Antiguo ID ${oldAliOrderId || "N/A"} (${reason}) -> Nuevo ID ${normalizedNewId}`,
      },
    });

    // Intentar sincronizar el nuevo pedido inmediatamente
    let syncResult: any = null;
    try {
      syncResult = await syncOrderTrackingWithAliExpress(order.id, normalizedNewId);
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: `✓ Pedido de AliExpress actualizado. El pedido anterior (#${oldAliOrderId || "N/A"}) ha quedado registrado como extraviado y se ha activado el nuevo pedido (#${normalizedNewId}).`,
      syncResult,
    });
  }

  if (action === "sync_tracking") {
    const parsed = SyncTrackingSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    try {
      const res = await syncOrderTrackingWithAliExpress(parsed.data.orderId, parsed.data.aliOrderId);
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
      return NextResponse.json(res);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Error consultando tracking en AliExpress." },
        { status: 502 }
      );
    }
  }

  if (action === "sync_all") {
    const parsed = SyncAllSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

    const connectedOrders = await prisma.order.findMany({
      where: { supplierOrderId: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, reference: true, supplierOrderId: true, supplierTrackingNumber: true },
    });

    let checked = 0;
    let withTracking = 0;
    let newlyUpdated = 0;
    let autoPreparing = 0;
    let autoNotified = 0;

    for (const o of connectedOrders) {
      if (!o.supplierOrderId?.trim()) continue;
      checked++;
      const hadBefore = Boolean(o.supplierTrackingNumber?.trim());
      const r = await syncOrderTrackingWithAliExpress(o.id, o.supplierOrderId).catch(() => null);
      if (r && r.ok) {
        if ((r as any).transitionedToPreparing) autoPreparing++;
        if ((r as any).transitionedToShipped) autoNotified++;
        if (r.hasTracking) {
          withTracking++;
          if (!hadBefore) newlyUpdated++;
        }
      }
    }

    const autoMsg =
      autoNotified > 0 || autoPreparing > 0
        ? ` Automatización: ${autoPreparing} a «Preparación en curso» y ${autoNotified} a «Enviado» con email enviado al cliente.`
        : "";

    return NextResponse.json({
      ok: true,
      checked,
      withTracking,
      newlyUpdated,
      autoPreparing,
      autoNotified,
      message: `Se han comprobado ${checked} pedido(s) conectados a AliExpress: ${withTracking} tienen código de seguimiento (${newlyUpdated} nuevo(s)).${autoMsg}`,
    });
  }

  return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
}
