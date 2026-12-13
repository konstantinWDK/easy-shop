import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiJson, hiddenHandler, requireCatalogApi } from "@/lib/catalog-integration";
import { knownPersonal, redact } from "@/lib/redact";

export const dynamic = "force-dynamic";

/**
 * Sincronización SOLO LECTURA para el espejo local de Agentes MAX (clave CATALOG_READ_KEY).
 *
 *   GET ?entity=taxonomy                       → categorías, marcas, personajes, características, estados (completo)
 *   GET ?entity=products&since=ISO&after=ID    → productos cambiados (con categorías, características, variantes)
 *   GET ?entity=orders&since=ISO&after=ID      → pedidos cambiados con líneas — SIN datos personales
 *   GET ?entity=crm&since=ISO&after=ID         → conversaciones de soporte (web, pedidos y buzón info@) con sus mensajes
 *   GET ?entity=customers&since=ISO&after=ID   → clientes (ref, nombre de pila, país…)
 *   GET ?entity=emails&since=ISO&after=ID      → emails enviados por la tienda
 *   GET ?entity=ids                            → ids vivos (para borrar en el espejo)
 *
 * Privacidad («lo justo para responder»): sale el NOMBRE DE PILA, la ciudad/país y el texto de los mensajes,
 * pero NUNCA email, teléfono, dirección exacta, DNI/CIF, IBAN, tarjetas ni IP: se enmascaran aquí (lib/redact),
 * también cuando aparecen escritos dentro de un mensaje. El cliente se identifica con un hash (HMAC).
 */
const PAGE = 300;
const num = (d: unknown) => Math.round(Number(d) * 1e4) / 1e4;
const plain = (h: string | null | undefined, n: number) =>
  (h || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

function cursor(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sinceRaw = sp.get("since");
  const since = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? new Date(sinceRaw) : new Date(0);
  const after = Math.max(0, Number(sp.get("after")) || 0);
  // (updatedAt, id) > (since, after): paginación estable aunque muchos cambien a la vez
  return { OR: [{ updatedAt: { gt: since } }, { updatedAt: since, id: { gt: after } }] };
}

const customerRef = (id: number | null) =>
  id == null ? null : crypto.createHmac("sha256", process.env.CATALOG_READ_KEY || "").update(`c:${id}`).digest("hex").slice(0, 12);

export async function GET(req: NextRequest) {
  const denied = await requireCatalogApi(req, "sync", 120, "read");
  if (denied) return denied;
  const entity = req.nextUrl.searchParams.get("entity");

  if (entity === "taxonomy") {
    const [categories, brands, attrs, features, states] = await Promise.all([
      prisma.category.findMany({
        select: { id: true, parentId: true, name: true, slug: true, levelDepth: true, position: true, active: true, metaTitle: true, metaDescription: true, description: true },
      }),
      prisma.brand.findMany({ select: { id: true, name: true, slug: true, active: true } }),
      prisma.attributeValue.findMany({ select: { id: true, name: true, group: { select: { name: true } } } }),
      prisma.featureValue.findMany({ select: { id: true, value: true, feature: { select: { id: true, name: true } } } }),
      prisma.orderState.findMany({ select: { id: true, name: true, paid: true, shipped: true, delivered: true } }),
    ]);
    const templates = await prisma.messageTemplate.findMany({ select: { id: true, name: true, subject: true, body: true, active: true }, orderBy: { position: "asc" } });
    return apiJson({
      at: new Date().toISOString(),
      categories: categories.map((c) => ({ ...c, description: plain(c.description, 1500) })),
      brands,
      attributes: attrs.map((a) => ({ id: a.id, group: a.group.name, name: a.name })),
      features: features.map((f) => ({ id: f.id, featureId: f.feature.id, feature: f.feature.name, value: f.value })),
      orderStates: states,
      templates,
    });
  }

  if (entity === "products") {
    const rows = await prisma.product.findMany({
      where: cursor(req),
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: PAGE,
      select: {
        id: true, name: true, slug: true, sku: true, ean13: true, supplierReference: true,
        price: true, wholesalePrice: true, taxRate: true, stock: true, active: true, onSale: true, condition: true,
        brandId: true, defaultCategoryId: true, shortDescription: true, description: true, metaTitle: true, metaDescription: true,
        createdAt: true, updatedAt: true,
        categories: { select: { categoryId: true } },
        features: {
          select: {
            featureValueId: true,
            feature: { select: { id: true, name: true } },
            featureValue: { select: { value: true } },
          },
        },
        images: { select: { id: true }, take: 20 },
        variants: {
          select: {
            id: true,
            sku: true,
            ean13: true,
            stock: true,
            priceImpact: true,
            isDefault: true,
            imageId: true,
            attributes: {
              select: {
                attributeValueId: true,
                attributeValue: {
                  select: {
                    name: true,
                    color: true,
                    group: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    return apiJson({
      at: new Date().toISOString(),
      done: rows.length < PAGE,
      rows: rows.map((p) => {
        const rate = 1 + Number(p.taxRate ?? 21) / 100;
        return {
          id: p.id, name: p.name, slug: p.slug, sku: p.sku, ean13: p.ean13, supplierReference: p.supplierReference,
          priceExcl: num(p.price), priceIncl: Math.round(Number(p.price) * rate * 100) / 100,
          wholesalePrice: num(p.wholesalePrice), taxRate: num(p.taxRate), stock: p.stock, active: p.active, onSale: p.onSale, condition: p.condition,
          brandId: p.brandId, defaultCategoryId: p.defaultCategoryId,
          shortDescription: plain(p.shortDescription, 800), description: plain(p.description, 3000),
          metaTitle: p.metaTitle, metaDescription: p.metaDescription,
          createdAt: p.createdAt, updatedAt: p.updatedAt, images: p.images.length,
          categoryIds: p.categories.map((c) => c.categoryId),
          featureValueIds: p.features.map((f) => f.featureValueId),
          features: p.features.map((f) => ({
            id: f.featureValueId,
            featureId: f.feature.id,
            name: f.feature.name,
            value: f.featureValue.value,
          })),
          variants: p.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            ean13: v.ean13,
            stock: v.stock,
            priceImpact: num(v.priceImpact),
            priceImpactIncl: Math.round(Number(v.priceImpact) * rate * 100) / 100,
            isDefault: v.isDefault,
            imageId: v.imageId,
            attributeValueIds: v.attributes.map((a) => a.attributeValueId),
            attributes: v.attributes.map((a) => ({
              id: a.attributeValueId,
              groupId: a.attributeValue.group.id,
              group: a.attributeValue.group.name,
              name: a.attributeValue.name,
              ...(a.attributeValue.color ? { color: a.attributeValue.color } : {}),
            })),
          })),
        };
      }),
    });
  }

  if (entity === "orders") {
    const rows = await prisma.order.findMany({
      where: cursor(req),
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: PAGE,
      select: {
        id: true, reference: true, customerId: true, stateId: true, paymentMethod: true, valid: true, testMode: true,
        totalPaidTaxIncl: true, totalPaidTaxExcl: true, totalProductsWt: true, totalShippingTaxIncl: true, totalDiscountsTaxIncl: true,
        supplierSource: true, supplierOrderId: true, invoiceDate: true, deliveryDate: true, createdAt: true, updatedAt: true,
        deliveryAddress: { select: { countryName: true, city: true, address1: true, address2: true, postcode: true, phone: true, phoneMobile: true, dni: true, vatNumber: true, lastName: true } },
        customer: { select: { firstName: true, lastName: true, email: true } },
        shippingNumber: true, supplierCarrier: true, supplierTrackingNumber: true, supplierTrackingUrl: true,
        history: { select: { note: true, createdAt: true, state: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
        payments: { select: { provider: true, method: true, status: true, amount: true, createdAt: true } },
        items: { select: { productId: true, variantId: true, productName: true, quantity: true, unitPriceTaxIncl: true, totalPriceTaxIncl: true } },
        refunds: { select: { amount: true, status: true, createdAt: true } },
      },
    });
    return apiJson({
      at: new Date().toISOString(),
      done: rows.length < PAGE,
      rows: rows.map((o) => ({
        id: o.id, reference: o.reference, customerRef: customerRef(o.customerId), stateId: o.stateId, paymentMethod: o.paymentMethod,
        valid: o.valid, testMode: o.testMode,
        totalPaid: num(o.totalPaidTaxIncl), totalPaidExcl: num(o.totalPaidTaxExcl), totalProducts: num(o.totalProductsWt),
        shipping: num(o.totalShippingTaxIncl), discounts: num(o.totalDiscountsTaxIncl),
        supplierSource: o.supplierSource, hasSupplierOrder: Boolean(o.supplierOrderId),
        country: o.deliveryAddress?.countryName ?? null,
        customerName: o.customer?.firstName?.trim().split(/\s+/)[0] || null, // solo nombre de pila
        city: o.deliveryAddress?.city ?? null,
        shippingNumber: o.shippingNumber, carrier: o.supplierCarrier, trackingNumber: o.supplierTrackingNumber, trackingUrl: o.supplierTrackingUrl,
        history: o.history.map((h) => ({
          state: h.state?.name ?? null,
          note: redact(h.note, knownPersonal(o.customer, [o.deliveryAddress?.address1, o.deliveryAddress?.postcode, o.deliveryAddress?.phone, o.deliveryAddress?.phoneMobile, o.deliveryAddress?.dni])),
          at: h.createdAt,
        })),
        payments: o.payments.map((p) => ({ provider: p.provider, method: p.method, status: p.status, amount: num(p.amount), at: p.createdAt })),
        invoiceDate: o.invoiceDate, deliveryDate: o.deliveryDate, createdAt: o.createdAt, updatedAt: o.updatedAt,
        items: o.items.map((i) => ({ productId: i.productId, variantId: i.variantId, name: i.productName, quantity: i.quantity, unitPrice: num(i.unitPriceTaxIncl), total: num(i.totalPriceTaxIncl) })),
        refunded: num(o.refunds.filter((r) => r.status !== "failed").reduce((a, r) => a + Number(r.amount), 0)),
      })),
    });
  }

  if (entity === "crm") {
    // Ventana fija (since) y paginación por id: una conversación cambia cuando cambia ella o llega un mensaje
    const sp = req.nextUrl.searchParams;
    const since = sp.get("since") && !Number.isNaN(Date.parse(sp.get("since")!)) ? new Date(sp.get("since")!) : new Date(0);
    const after = Math.max(0, Number(sp.get("after")) || 0);
    const rows = await prisma.customerThread.findMany({
      where: {
        id: { gt: after },
        OR: [{ updatedAt: { gt: since } }, { lastMessageAt: { gt: since } }, { messages: { some: { updatedAt: { gt: since } } } }],
      },
      orderBy: { id: "asc" },
      take: 100,
      select: {
        id: true, customerId: true, orderId: true, productId: true, channel: true, status: true, subject: true, email: true,
        lastAuthorType: true, lastMessageAt: true, createdAt: true, updatedAt: true,
        customer: { select: { firstName: true, lastName: true, email: true, addresses: { select: { address1: true, address2: true, postcode: true, phone: true, phoneMobile: true, dni: true, vatNumber: true, lastName: true } } } },
        messages: {
          orderBy: { createdAt: "asc" },
          select: { id: true, authorType: true, body: true, isPrivate: true, fileName: true, createdAt: true, employee: { select: { firstName: true } } },
        },
      },
    });
    return apiJson({
      at: new Date().toISOString(),
      done: rows.length < 100,
      rows: rows.map((t) => {
        const known = knownPersonal(t.customer, [t.email]);
        return {
          id: t.id, customerRef: customerRef(t.customerId), customerName: t.customer?.firstName?.trim().split(/\s+/)[0] || null,
          orderId: t.orderId, productId: t.productId, channel: t.channel, status: t.status, subject: redact(t.subject, known),
          lastAuthor: t.lastAuthorType, lastMessageAt: t.lastMessageAt, createdAt: t.createdAt, updatedAt: t.updatedAt,
          messages: t.messages.map((m) => ({
            id: m.id, author: m.authorType, staff: m.employee?.firstName ?? null, isPrivate: m.isPrivate, hasFile: Boolean(m.fileName),
            body: redact(m.body, known).slice(0, 20000), at: m.createdAt,
          })),
        };
      }),
    });
  }

  if (entity === "customers") {
    const rows = await prisma.customer.findMany({
      where: cursor(req),
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: PAGE,
      select: { id: true, firstName: true, isGuest: true, newsletter: true, active: true, deleted: true, createdAt: true, updatedAt: true, addresses: { select: { countryName: true, city: true }, take: 1 } },
    });
    return apiJson({
      at: new Date().toISOString(),
      done: rows.length < PAGE,
      rows: rows.map((c) => ({
        id: c.id, ref: customerRef(c.id), firstName: c.firstName?.trim().split(/\s+/)[0] || null, isGuest: c.isGuest, newsletter: c.newsletter,
        active: c.active && !c.deleted, country: c.addresses[0]?.countryName ?? null, city: c.addresses[0]?.city ?? null,
        createdAt: c.createdAt, updatedAt: c.updatedAt,
      })),
    });
  }

  if (entity === "emails") {
    const sp = req.nextUrl.searchParams;
    const since = sp.get("since") && !Number.isNaN(Date.parse(sp.get("since")!)) ? new Date(sp.get("since")!) : new Date(0);
    const after = Math.max(0, Number(sp.get("after")) || 0);
    const rows = await prisma.emailLog.findMany({
      where: { OR: [{ createdAt: { gt: since } }, { createdAt: since, id: { gt: after } }] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: PAGE,
      select: { id: true, kind: true, status: true, subject: true, bodyText: true, orderId: true, customerId: true, threadId: true, to: true, createdAt: true },
    });
    return apiJson({
      at: new Date().toISOString(),
      done: rows.length < PAGE,
      rows: rows.map((e) => ({
        id: e.id, kind: e.kind, status: e.status, subject: redact(e.subject, [e.to]), body: redact(e.bodyText, [e.to]).slice(0, 8000),
        orderId: e.orderId, threadId: e.threadId, customerRef: customerRef(e.customerId), updatedAt: e.createdAt,
      })),
    });
  }

  if (entity === "ids") {
    const [products, orders, threads] = await Promise.all([
      prisma.product.findMany({ select: { id: true } }),
      prisma.order.findMany({ select: { id: true } }),
      prisma.customerThread.findMany({ select: { id: true } }),
    ]);
    return apiJson({ at: new Date().toISOString(), products: products.map((p) => p.id), orders: orders.map((o) => o.id), threads: threads.map((t) => t.id) });
  }

  return apiJson({ error: "entity desconocida" }, 400);
}

export const POST = hiddenHandler;
export const PUT = hiddenHandler;
export const PATCH = hiddenHandler;
export const DELETE = hiddenHandler;
