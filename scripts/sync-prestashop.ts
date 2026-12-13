/**
 * Sincronización incremental PrestaShop (tienda en vivo) -> juguetesmax-v2.
 *
 * Trae por el Webservice de PrestaShop los pedidos nuevos (y los modificados
 * recientemente) con sus clientes, direcciones, líneas y facturas. Nunca borra
 * nada: crea lo que falta y actualiza lo que ya existe, emparejando por legacyId.
 *
 * Uso:
 *   npm run sync:prestashop -- --dry-run      # solo muestra lo que haría
 *   npm run sync:prestashop                   # sincroniza
 *   npm run sync:prestashop -- --days=30      # re-revisa pedidos modificados en 30 días
 *   npm run sync:prestashop -- --from-id=1200 # fuerza a traer pedidos desde ese id
 *   npm run sync:prestashop -- --backfill     # pagos e historial de todos los pedidos (una vez)
 *
 * Variables de entorno (.env):
 *   PRESTASHOP_WS_URL  (por defecto https://juguetesmax.com)
 *   PRESTASHOP_WS_KEY  clave del webservice con permiso GET sobre:
 *                      orders, order_details, order_states, order_invoices,
 *                      customers, addresses, countries, states, order_payments,
 *                      order_histories, customer_threads, customer_messages
 */
import fs from "fs";
import path from "path";
import { PrismaClient, Prisma } from "@prisma/client";
import { isBlockedSender, touchThread } from "../src/lib/support";
import { scoreContactMessage } from "../src/lib/spam";

const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^"|"$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const LANG_ES = 2;
const CHUNK = 50;

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const argVal = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const DAYS = Number(argVal("days") ?? 14);
const FROM_ID = argVal("from-id") ? Number(argVal("from-id")) : null;
/** --backfill: trae pagos e historial de TODOS los pedidos importados (una vez, tras la migración). */
const BACKFILL = args.includes("--backfill");

const WS_URL = (process.env.PRESTASHOP_WS_URL || "https://juguetesmax.com").replace(/\/+$/, "");
const WS_KEY = process.env.PRESTASHOP_WS_KEY || "";

const prisma = new PrismaClient();

type Row = Record<string, any>;

// ---------------------------------------------------------------------------
// Cliente del Webservice
// ---------------------------------------------------------------------------
let useQueryAuth = false;

async function ws(resource: string, params: Record<string, string> = {}): Promise<Row[]> {
  const url = new URL(`${WS_URL}/api/${resource}`);
  url.searchParams.set("output_format", "JSON");
  url.searchParams.set("display", "full");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const doFetch = () => {
    const u = new URL(url);
    const headers: Record<string, string> = { Accept: "application/json" };
    if (useQueryAuth) u.searchParams.set("ws_key", WS_KEY);
    else headers.Authorization = "Basic " + Buffer.from(`${WS_KEY}:`).toString("base64");
    return fetch(u, { headers });
  };

  let res = await doFetch();
  // Algunos hostings (Plesk + PHP-FPM) no pasan la cabecera Authorization a PHP.
  if (res.status === 401 && !useQueryAuth) {
    useQueryAuth = true;
    res = await doFetch();
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`Webservice ${resource} -> HTTP ${res.status}: ${body}`);
  }
  const text = await res.text();
  if (!text.trim()) return [];
  const json = JSON.parse(text);
  // PrestaShop devuelve [] cuando no hay resultados y {recurso: [...]} cuando sí.
  if (Array.isArray(json)) return [];
  const list = json[resource] ?? Object.values(json)[0];
  return Array.isArray(list) ? list : list ? [list] : [];
}

/** Trae registros por lista de ids, en bloques. */
async function wsByIds(resource: string, ids: number[], extra: Record<string, string> = {}) {
  const out: Row[] = [];
  const unique = [...new Set(ids.filter((n) => n > 0))];
  for (let i = 0; i < unique.length; i += CHUNK) {
    const part = unique.slice(i, i + CHUNK);
    out.push(...(await ws(resource, { "filter[id]": `[${part.join("|")}]`, ...extra })));
  }
  return out;
}

/** Trae todas las páginas de una consulta. */
async function wsAll(resource: string, params: Record<string, string>) {
  const out: Row[] = [];
  const page = 100;
  for (let offset = 0; ; offset += page) {
    const rows = await ws(resource, { ...params, limit: `${offset},${page}` });
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function safeDate(val: unknown): Date {
  if (!val || String(val).startsWith("0000-00-00")) return new Date();
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? new Date() : d;
}
function optDate(val: unknown): Date | null {
  if (!val || String(val).startsWith("0000-00-00")) return null;
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? null : d;
}
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const optStr = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const bool = (v: unknown) => v === true || v === 1 || v === "1";

/** Campo multi-idioma del webservice: puede venir como string o como [{id, value}]. */
function lang(v: unknown): string {
  if (Array.isArray(v)) {
    const es = v.find((x: any) => Number(x.id) === LANG_ES) ?? v[0];
    return str(es?.value);
  }
  return str(v);
}

function fmtDateTime(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Usa el id de PrestaShop como id propio si está libre (igual que la migración inicial). */
async function freeId(
  tx: Prisma.TransactionClient,
  table: "customer" | "address" | "order" | "orderItem" | "invoice" | "orderState",
  id: number
): Promise<number | undefined> {
  const found = await (tx[table] as any).findUnique({ where: { id }, select: { id: true } });
  return found ? undefined : id;
}

const stats = {
  ordersNew: 0,
  ordersUpdated: 0,
  customersNew: 0,
  addressesNew: 0,
  itemsUpserted: 0,
  invoicesNew: 0,
  statesNew: 0,
  payments: 0,
  histories: 0,
  threads: 0,
  messages: 0,
  couponUses: 0,
  spam: 0,
  warnings: [] as string[],
};

/** Pasarela con la que se puede operar (reembolsos) según el módulo de PrestaShop. */
export function providerFromModule(module: string | null | undefined): string {
  const m = (module || "").toLowerCase();
  if (m === "ps_checkout" || m === "paypal") return "paypal";
  if (m.startsWith("braintree")) return "braintree";
  if (m.startsWith("stripe")) return "stripe";
  return "manual";
}

/** Pagos de PrestaShop (order_payments). refs = null → todos. */
async function syncPayments(refs: string[] | null) {
  let rows: Row[] = [];
  try {
    if (refs === null) rows = await wsAll("order_payments", { sort: "[id_ASC]" });
    else {
      const unique = [...new Set(refs.filter(Boolean))];
      for (let i = 0; i < unique.length; i += CHUNK)
        rows.push(...(await wsAll("order_payments", { "filter[order_reference]": `[${unique.slice(i, i + CHUNK).join("|")}]` })));
    }
  } catch (e) {
    stats.warnings.push(`No se pudieron leer pagos (order_payments): ${(e as Error).message}`);
    return;
  }
  const orders = await prisma.order.findMany({
    where: { reference: { in: [...new Set(rows.map((r) => str(r.order_reference)))] } },
    select: { id: true, reference: true, paymentModule: true },
    orderBy: { id: "asc" },
  });
  const byRef = new Map<string, { id: number; paymentModule: string | null }>();
  for (const o of orders) if (!byRef.has(o.reference)) byRef.set(o.reference, o);

  for (const p of rows) {
    const order = byRef.get(str(p.order_reference));
    if (!order) continue;
    const lid = num(p.id);
    const data = {
      orderId: order.id,
      provider: providerFromModule(order.paymentModule),
      method: str(p.payment_method) || "Pago",
      transactionId: optStr(p.transaction_id),
      amount: num(p.amount),
      currency: "EUR",
      cardBrand: optStr(p.card_brand),
      cardLast4: optStr(str(p.card_number).replace(/[^0-9]/g, "").slice(-4)),
      createdAt: safeDate(p.date_add),
    };
    stats.payments++;
    if (DRY) continue;
    const found = await prisma.orderPayment.findUnique({ where: { legacyId: lid }, select: { id: true } });
    if (found) await prisma.orderPayment.update({ where: { id: found.id }, data });
    else {
      const taken = await prisma.orderPayment.findUnique({ where: { id: lid }, select: { id: true } });
      await prisma.orderPayment.create({ data: { ...(taken ? {} : { id: lid }), legacyId: lid, ...data } });
    }
  }
}

/** Historial de estados (order_histories) de los pedidos sincronizados. */
async function syncHistories(psOrderIds: number[]) {
  const rows: Row[] = [];
  try {
    for (let i = 0; i < psOrderIds.length; i += CHUNK)
      rows.push(...(await wsAll("order_histories", { "filter[id_order]": `[${psOrderIds.slice(i, i + CHUNK).join("|")}]` })));
  } catch (e) {
    stats.warnings.push(`No se pudo leer el historial (order_histories): ${(e as Error).message}`);
    return;
  }
  const orders = new Map(
    (await prisma.order.findMany({ where: { legacyId: { in: psOrderIds } }, select: { id: true, legacyId: true } })).map(
      (o) => [o.legacyId!, o.id]
    )
  );
  const states = new Map(
    (await prisma.orderState.findMany({ select: { id: true, legacyId: true } })).map((s) => [s.legacyId, s.id])
  );
  const employees = new Map(
    (await prisma.employee.findMany({ select: { id: true, legacyId: true } })).map((e) => [e.legacyId, e.id])
  );
  for (const h of rows) {
    const orderId = orders.get(num(h.id_order));
    if (!orderId) continue;
    stats.histories++;
    if (DRY) continue;
    const lid = num(h.id);
    const data = {
      orderId,
      stateId: states.get(num(h.id_order_state)) ?? null,
      employeeId: employees.get(num(h.id_employee)) ?? null,
      createdAt: safeDate(h.date_add),
    };
    await prisma.orderHistory.upsert({ where: { legacyId: lid }, update: data, create: { legacyId: lid, ...data } });
  }
}

/**
 * Qué cupón usó cada pedido con descuento. La API de PrestaShop no lo expone (order_cart_rule),
 * pero al usarse un cupón PrestaShop actualiza su date_upd en el mismo segundo que el pedido.
 * Si eso no cuadra, se busca un único cupón cuyo % o importe coincida con el descuento.
 */
async function syncCouponUses(psOrderIds: number[]) {
  const orders = await prisma.order.findMany({
    where: { legacyId: { in: psOrderIds }, totalDiscountsTaxIncl: { gt: 0 }, cartRules: { none: {} } },
    select: { id: true, legacyId: true, createdAt: true, totalProductsWt: true, totalDiscountsTaxIncl: true, totalDiscountsTaxExcl: true, customer: { select: { email: true } } },
  });
  if (!orders.length) return;
  let rules: Row[] = [];
  try {
    rules = await ws("cart_rules", { display: "[id,code,date_upd,reduction_percent,reduction_amount]" });
  } catch (e) {
    stats.warnings.push(`No se pudieron leer cupones (cart_rules): ${(e as Error).message}`);
    return;
  }
  const v2Rules = new Map((await prisma.cartRule.findMany({ select: { id: true, legacyId: true, code: true, name: true } })).map((r) => [r.legacyId!, r]));
  for (const o of orders) {
    const t = +o.createdAt;
    let match = rules.filter((r) => str(r.code) && Math.abs(+safeDate(r.date_upd) - t) <= 3000);
    if (match.length !== 1) {
      const pct = (Number(o.totalDiscountsTaxIncl) / Math.max(0.01, Number(o.totalProductsWt))) * 100;
      match = rules.filter(
        (r) => str(r.code) && ((num(r.reduction_percent) > 0 && Math.abs(num(r.reduction_percent) - pct) < 0.1) ||
          (num(r.reduction_amount) > 0 && Math.abs(num(r.reduction_amount) - Number(o.totalDiscountsTaxIncl)) < 0.01))
      );
    }
    const rule = match.length === 1 ? v2Rules.get(num(match[0].id)) : undefined;
    if (!rule) {
      stats.warnings.push(`Pedido #${o.legacyId}: tiene descuento pero no se ha podido saber qué cupón usó`);
      continue;
    }
    stats.couponUses++;
    if (DRY) continue;
    await prisma.orderCartRule.create({
      data: { orderId: o.id, cartRuleId: rule.id, code: rule.code, name: rule.name, valueTaxIncl: o.totalDiscountsTaxIncl,
        valueTaxExcl: o.totalDiscountsTaxExcl, customerEmail: o.customer?.email.toLowerCase() ?? null },
    });
  }
}

/** Clientes registrados (aunque no hayan comprado) y direcciones creadas desde `since`. */
async function syncCustomersAndAddresses(since: Date) {
  const range = `[${fmtDateTime(since)},${fmtDateTime(new Date(Date.now() + 86400_000))}]`;
  let customers: Row[] = [];
  let addresses: Row[] = [];
  try {
    customers = await wsAll("customers", { "filter[date_add]": range, date: "1", sort: "[id_ASC]" });
    addresses = await wsAll("addresses", { "filter[date_add]": range, date: "1", sort: "[id_ASC]" });
  } catch (e) {
    stats.warnings.push(`No se pudieron leer clientes/direcciones recientes: ${(e as Error).message}`);
    return;
  }
  const countryNames = new Map<number, string>();
  try {
    for (const c of await wsByIds("countries", addresses.map((a) => num(a.id_country)), { language: String(LANG_ES) }))
      countryNames.set(num(c.id), lang(c.name));
  } catch {
    // sin permiso: España por defecto
  }
  const ctx = {
    customersById: new Map(customers.map((c) => [num(c.id), c])),
    addressesById: new Map(addresses.map((a) => [num(a.id), a])),
    details: [],
    invoices: [],
    countryNames,
    stateNames: new Map<number, string>(),
    productMap: new Map<number, number>(),
    variantMap: new Map<number, number>(),
    stateMap: new Map<number, number>(),
  } as Ctx;
  // Clientes de las direcciones que aún no estén en la lista.
  const extra = addresses.map((a) => num(a.id_customer)).filter((id) => id && !ctx.customersById.has(id));
  if (extra.length) for (const c of await wsByIds("customers", extra)) ctx.customersById.set(num(c.id), c);

  for (const c of customers) {
    if (DRY) {
      if (!(await prisma.customer.findUnique({ where: { legacyId: num(c.id) }, select: { id: true } }))) stats.customersNew++;
      continue;
    }
    await prisma.$transaction((tx) => ensureCustomer(tx, num(c.id), ctx));
  }
  for (const a of addresses) {
    if (DRY) {
      if (!(await prisma.address.findUnique({ where: { legacyId: num(a.id) }, select: { id: true } }))) stats.addressesNew++;
      continue;
    }
    await prisma.$transaction(async (tx) => {
      const customerId = await ensureCustomer(tx, num(a.id_customer), ctx);
      await ensureAddress(tx, num(a.id), customerId, ctx);
    });
  }
}

/** Conversaciones del servicio de atención al cliente modificadas desde `since`. */
async function syncThreads(since: Date) {
  let threads: Row[] = [];
  try {
    threads = await wsAll("customer_threads", {
      "filter[date_upd]": `[${fmtDateTime(since)},${fmtDateTime(new Date(Date.now() + 86400_000))}]`,
      date: "1",
      sort: "[id_ASC]",
    });
  } catch (e) {
    stats.warnings.push(`No se pudieron leer conversaciones (customer_threads): ${(e as Error).message}`);
    return;
  }
  if (!threads.length) return;
  const messages: Row[] = [];
  const tids = threads.map((t) => num(t.id));
  for (let i = 0; i < tids.length; i += CHUNK)
    messages.push(...(await wsAll("customer_messages", { "filter[id_customer_thread]": `[${tids.slice(i, i + CHUNK).join("|")}]` })));

  const lookup = async (model: "customer" | "order" | "product" | "employee", ids: number[]) =>
    new Map(
      ((await (prisma[model] as any).findMany({
        where: { legacyId: { in: [...new Set(ids.filter(Boolean))] } },
        select: { id: true, legacyId: true },
      })) as Array<{ id: number; legacyId: number }>).map((r) => [r.legacyId, r.id])
    );
  const customers = await lookup("customer", threads.map((t) => num(t.id_customer)));
  const ordersMap = await lookup("order", threads.map((t) => num(t.id_order)));
  const productsMap = await lookup("product", threads.map((t) => num(t.id_product)));
  const employees = await lookup("employee", messages.map((m) => num(m.id_employee)));

  const threadIds = new Map<number, number>();
  for (const t of threads) {
    const lid = num(t.id);
    stats.threads++;
    if (DRY) continue;
    const data = {
      customerId: customers.get(num(t.id_customer)) ?? null,
      orderId: ordersMap.get(num(t.id_order)) ?? null,
      productId: productsMap.get(num(t.id_product)) ?? null,
      contactId: num(t.id_contact),
      email: str(t.email),
      status: str(t.status) || "open",
      token: optStr(t.token),
    };
    const found = await prisma.customerThread.findUnique({ where: { legacyId: lid }, select: { id: true } });
    if (found) {
      await prisma.customerThread.update({ where: { id: found.id }, data });
      threadIds.set(lid, found.id);
    } else {
      const taken = await prisma.customerThread.findUnique({ where: { id: lid }, select: { id: true } });
      const created = await prisma.customerThread.create({
        data: { ...(taken ? {} : { id: lid }), legacyId: lid, ...data, createdAt: safeDate(t.date_add) },
      });
      threadIds.set(lid, created.id);
    }
  }
  for (const m of messages) {
    stats.messages++;
    if (DRY) continue;
    const threadId = threadIds.get(num(m.id_customer_thread));
    if (!threadId) continue;
    const lid = num(m.id);
    if (await prisma.customerMessage.findUnique({ where: { legacyId: lid }, select: { id: true } })) continue;
    const employeeId = employees.get(num(m.id_employee)) ?? null;
    const taken = await prisma.customerMessage.findUnique({ where: { id: lid }, select: { id: true } });
    await prisma.customerMessage.create({
      data: {
        ...(taken ? {} : { id: lid }),
        legacyId: lid,
        threadId,
        employeeId,
        authorType: num(m.id_employee) ? "STAFF" : "CUSTOMER",
        body: str(m.message),
        fileName: optStr(m.file_name),
        ipAddress: optStr(m.ip_address),
        userAgent: optStr(m.user_agent),
        isPrivate: bool(m.private),
        isRead: bool(m.read),
        createdAt: safeDate(m.date_add),
      },
    });
  }
  if (!DRY) for (const id of Array.from(threadIds.values())) await touchThread(prisma, id);

  // Spam del formulario de contacto: conversaciones abiertas sin respuesta de la tienda.
  if (!DRY) {
    for (const id of Array.from(threadIds.values())) {
      const t = await prisma.customerThread.findUnique({
        where: { id },
        include: { messages: { orderBy: { createdAt: "asc" }, select: { authorType: true, body: true } } },
      });
      if (!t || t.status === "spam" || t.messages.some((m) => m.authorType === "STAFF")) continue;
      const first = t.messages.find((m) => m.authorType === "CUSTOMER");
      const blocked = await isBlockedSender(prisma, t.email);
      const v = scoreContactMessage({ email: t.email, body: first?.body || "", subject: t.subject, hasCustomerOrOrder: Boolean(t.customerId || t.orderId) });
      if (blocked || v.spam) {
        await prisma.customerThread.update({ where: { id }, data: { status: "spam" } });
        stats.spam++;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------
async function main() {
  if (!WS_KEY) {
    throw new Error(
      "Falta PRESTASHOP_WS_KEY en .env. Créala en PrestaShop: Parámetros avanzados → Webservice (solo GET)."
    );
  }
  console.log(`🔄 Sincronizando pedidos desde ${WS_URL}${DRY ? " (DRY-RUN, no se escribe nada)" : ""}`);

  // 1. Qué pedidos traer: los nuevos + los modificados en los últimos DAYS días.
  const maxLegacy = await prisma.order.aggregate({ _max: { legacyId: true } });
  const startId = FROM_ID ?? (maxLegacy._max.legacyId ?? 0) + 1;
  console.log(`   Último pedido importado: #${maxLegacy._max.legacyId ?? "-"} → nuevos desde #${startId}`);

  const newOrders = await wsAll("orders", {
    "filter[id]": `[${startId},999999999]`,
    sort: "[id_ASC]",
  });

  const since = new Date(Date.now() - DAYS * 86400_000);
  const changedOrders = await wsAll("orders", {
    "filter[date_upd]": `[${fmtDateTime(since)},${fmtDateTime(new Date(Date.now() + 86400_000))}]`,
    date: "1",
    sort: "[id_ASC]",
  });

  const byId = new Map<number, Row>();
  for (const o of [...newOrders, ...changedOrders]) byId.set(num(o.id), o);
  const orders = [...byId.values()].sort((a, b) => num(a.id) - num(b.id));
  console.log(
    `   PrestaShop: ${newOrders.length} pedidos nuevos, ${changedOrders.length} modificados en ${DAYS} días (${orders.length} en total)`
  );
  if (!orders.length && !BACKFILL) {
    await syncCustomersAndAddresses(new Date(Date.now() - DAYS * 86400_000));
    await syncThreads(new Date(Date.now() - DAYS * 86400_000));
    console.log(`✅ No hay pedidos que sincronizar. Conversaciones revisadas: ${stats.threads}/${stats.messages}`);
    return;
  }

  // 2. Datos relacionados.
  const orderIds = orders.map((o) => num(o.id));
  const customerIds = orders.map((o) => num(o.id_customer));
  const addressIds = orders.flatMap((o) => [num(o.id_address_delivery), num(o.id_address_invoice)]);

  const [psCustomers, psAddresses, psStates] = await Promise.all([
    wsByIds("customers", customerIds),
    wsByIds("addresses", addressIds),
    ws("order_states", { language: String(LANG_ES) }),
  ]);
  const psDetails: Row[] = [];
  const psInvoices: Row[] = [];
  for (let i = 0; i < orderIds.length; i += CHUNK) {
    const part = orderIds.slice(i, i + CHUNK).join("|");
    psDetails.push(...(await wsAll("order_details", { "filter[id_order]": `[${part}]` })));
    try {
      psInvoices.push(...(await wsAll("order_invoices", { "filter[id_order]": `[${part}]` })));
    } catch (e) {
      stats.warnings.push(`No se pudieron leer facturas (order_invoices): ${(e as Error).message}`);
    }
  }

  // Países y provincias (opcional: si la clave no tiene permiso se usa "España").
  const countryNames = new Map<number, string>();
  const stateNames = new Map<number, string>();
  try {
    for (const c of await wsByIds("countries", psAddresses.map((a) => num(a.id_country)), { language: String(LANG_ES) }))
      countryNames.set(num(c.id), lang(c.name));
    for (const s of await wsByIds("states", psAddresses.map((a) => num(a.id_state))))
      stateNames.set(num(s.id), str(s.name));
  } catch (e) {
    stats.warnings.push(`Sin permiso para countries/states, se usará "España": ${(e as Error).message}`);
  }

  const customersById = new Map(psCustomers.map((c) => [num(c.id), c]));
  const addressesById = new Map(psAddresses.map((a) => [num(a.id), a]));
  const detailsByOrder = new Map<number, Row[]>();
  for (const d of psDetails) {
    const k = num(d.id_order);
    if (!detailsByOrder.has(k)) detailsByOrder.set(k, []);
    detailsByOrder.get(k)!.push(d);
  }
  const invoicesByOrder = new Map<number, Row[]>();
  for (const inv of psInvoices) {
    const k = num(inv.id_order);
    if (!invoicesByOrder.has(k)) invoicesByOrder.set(k, []);
    invoicesByOrder.get(k)!.push(inv);
  }

  // Productos y variantes de la v2, por id de PrestaShop.
  const products = await prisma.product.findMany({
    where: { legacyId: { in: [...new Set(psDetails.map((d) => num(d.product_id)))] } },
    select: { id: true, legacyId: true },
  });
  const variants = await prisma.productVariant.findMany({
    where: { legacyId: { in: [...new Set(psDetails.map((d) => num(d.product_attribute_id)).filter(Boolean))] } },
    select: { id: true, legacyId: true },
  });
  const productMap = new Map(products.map((p) => [p.legacyId!, p.id]));
  const variantMap = new Map(variants.map((v) => [v.legacyId!, v.id]));

  // 3. Estados de pedido.
  const stateMap = new Map<number, number>();
  for (const s of await prisma.orderState.findMany({ select: { id: true, legacyId: true } }))
    if (s.legacyId) stateMap.set(s.legacyId, s.id);
  for (const s of psStates) {
    const lid = num(s.id);
    if (stateMap.has(lid)) continue;
    stats.statesNew++;
    if (DRY) continue;
    const created = await prisma.$transaction(async (tx) =>
      tx.orderState.create({
        data: {
          id: await freeId(tx, "orderState", lid),
          legacyId: lid,
          name: lang(s.name) || `Estado #${lid}`,
          color: s.color ? str(s.color) : "#3b82f6",
          template: optStr(lang(s.template)),
        },
      })
    );
    stateMap.set(lid, created.id);
  }

  // 4. Pedido a pedido, cada uno en su propia transacción.
  for (const o of orders) {
    const lid = num(o.id);
    try {
      await syncOrder(o, {
        customersById,
        addressesById,
        details: detailsByOrder.get(lid) || [],
        invoices: invoicesByOrder.get(lid) || [],
        countryNames,
        stateNames,
        productMap,
        variantMap,
        stateMap,
      });
    } catch (e) {
      stats.warnings.push(`Pedido #${lid} (${str(o.reference)}) no sincronizado: ${(e as Error).message}`);
    }
  }

  // 5. Pagos (ID de transacción para reembolsos), historial y conversaciones.
  await syncPayments(BACKFILL ? null : orders.map((o) => str(o.reference)));
  const historyIds = BACKFILL
    ? (await prisma.order.findMany({ where: { legacyId: { not: null } }, select: { legacyId: true } })).map((o) => o.legacyId!)
    : orderIds;
  await syncHistories(historyIds);
  await syncCustomersAndAddresses(since);
  await syncCouponUses(orderIds);
  await syncThreads(since);

  // 6. Ajustar secuencias para que los ids nuevos de la v2 no choquen.
  if (!DRY) {
    for (const t of [
      "Customer", "Address", "OrderState", "Order", "OrderItem", "Invoice",
      "OrderPayment", "OrderHistory", "CustomerThread", "CustomerMessage",
    ]) {
      await prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE((SELECT MAX(id) FROM "${t}"), 0) + 1, false)`
      );
    }
  }

  console.log("\n📊 Resultado" + (DRY ? " (simulado)" : ""));
  console.log(`   Pedidos nuevos:        ${stats.ordersNew}`);
  console.log(`   Pedidos actualizados:  ${stats.ordersUpdated}`);
  console.log(`   Clientes nuevos:       ${stats.customersNew}`);
  console.log(`   Direcciones nuevas:    ${stats.addressesNew}`);
  console.log(`   Líneas de pedido:      ${stats.itemsUpserted}`);
  console.log(`   Facturas nuevas:       ${stats.invoicesNew}`);
  console.log(`   Estados nuevos:        ${stats.statesNew}`);
  console.log(`   Pagos (transacciones): ${stats.payments}`);
  console.log(`   Historial de estados:  ${stats.histories}`);
  console.log(`   Conversaciones/mens.:  ${stats.threads}/${stats.messages}`);
  console.log(`   Cupones usados:        ${stats.couponUses}`);
  console.log(`   Spam del formulario:   ${stats.spam}`);
  if (stats.warnings.length) {
    console.log(`\n⚠️  Avisos (${stats.warnings.length}):`);
    for (const w of stats.warnings) console.log(`   - ${w}`);
  }
}

type Ctx = {
  customersById: Map<number, Row>;
  addressesById: Map<number, Row>;
  details: Row[];
  invoices: Row[];
  countryNames: Map<number, string>;
  stateNames: Map<number, string>;
  productMap: Map<number, number>;
  variantMap: Map<number, number>;
  stateMap: Map<number, number>;
};

async function syncOrder(o: Row, ctx: Ctx) {
  const lid = num(o.id);
  const existing = await prisma.order.findUnique({ where: { legacyId: lid }, select: { id: true } });
  const stateId = ctx.stateMap.get(num(o.current_state)) ?? null;

  const orderFields = {
    reference: str(o.reference) || `ORD-${lid}`,
    stateId,
    paymentMethod: str(o.payment) || "Pago online",
    paymentModule: optStr(o.module),
    shippingNumber: optStr(o.shipping_number),
    totalDiscountsTaxExcl: num(o.total_discounts_tax_excl),
    totalDiscountsTaxIncl: num(o.total_discounts_tax_incl),
    totalPaidTaxExcl: num(o.total_paid_tax_excl),
    totalPaidTaxIncl: num(o.total_paid_tax_incl),
    totalPaidReal: num(o.total_paid_real),
    totalProducts: num(o.total_products),
    totalProductsWt: num(o.total_products_wt),
    totalShippingTaxExcl: num(o.total_shipping_tax_excl),
    totalShippingTaxIncl: num(o.total_shipping_tax_incl),
    carrierTaxRate: num(o.carrier_tax_rate),
    invoiceNumber: num(o.invoice_number),
    deliveryNumber: num(o.delivery_number),
    invoiceDate: optDate(o.invoice_date),
    deliveryDate: optDate(o.delivery_date),
    valid: bool(o.valid),
  };

  if (DRY) {
    if (existing) stats.ordersUpdated++;
    else {
      stats.ordersNew++;
      console.log(
        `   + #${lid} ${orderFields.reference}  ${orderFields.totalPaidTaxIncl.toFixed(2)} €  ${str(o.date_add)}  (${ctx.details.length} líneas)`
      );
    }
    stats.itemsUpserted += ctx.details.length;
    const cid = num(o.id_customer);
    if (cid && ctx.customersById.has(cid) && !(await prisma.customer.findUnique({ where: { legacyId: cid } })))
      stats.customersNew++;
    for (const aid of new Set([num(o.id_address_delivery), num(o.id_address_invoice)]))
      if (aid && ctx.addressesById.has(aid) && !(await prisma.address.findUnique({ where: { legacyId: aid } })))
        stats.addressesNew++;
    for (const d of ctx.details)
      if (!ctx.productMap.has(num(d.product_id)))
        stats.warnings.push(`Pedido #${lid}: producto PS #${num(d.product_id)} "${str(d.product_name)}" no existe en la v2`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    // Cliente
    const customerId = await ensureCustomer(tx, num(o.id_customer), ctx);
    // Direcciones
    const deliveryAddressId = await ensureAddress(tx, num(o.id_address_delivery), customerId, ctx);
    const invoiceAddressId = await ensureAddress(tx, num(o.id_address_invoice), customerId, ctx);

    let orderId: number;
    if (existing) {
      await tx.order.update({
        where: { id: existing.id },
        data: { ...orderFields, customerId, deliveryAddressId, invoiceAddressId },
      });
      orderId = existing.id;
      stats.ordersUpdated++;
    } else {
      const created = await tx.order.create({
        data: {
          id: await freeId(tx, "order", lid),
          legacyId: lid,
          ...orderFields,
          customerId,
          deliveryAddressId,
          invoiceAddressId,
          createdAt: safeDate(o.date_add),
        },
      });
      orderId = created.id;
      stats.ordersNew++;
      console.log(`   + #${lid} ${orderFields.reference}  ${orderFields.totalPaidTaxIncl.toFixed(2)} €`);
    }

    // Líneas
    for (const d of ctx.details) {
      const dlid = num(d.id);
      const pid = num(d.product_id);
      const vid = num(d.product_attribute_id);
      const productId = ctx.productMap.get(pid) ?? null;
      const variantId = vid ? ctx.variantMap.get(vid) ?? null : null;
      if (!productId)
        stats.warnings.push(`Pedido #${lid}: producto PS #${pid} "${str(d.product_name)}" no existe en la v2 (se guarda solo el nombre)`);
      const qty = num(d.product_quantity) || 1;
      const unitExcl = num(d.unit_price_tax_excl);
      const unitIncl = num(d.unit_price_tax_incl);
      const taxRate =
        d.tax_rate !== undefined && d.tax_rate !== ""
          ? num(d.tax_rate)
          : unitExcl > 0
            ? Math.round((unitIncl / unitExcl - 1) * 1000) / 10
            : 21;
      const itemData = {
        orderId,
        productId,
        variantId,
        productName: str(d.product_name) || "Producto",
        productReference: optStr(d.product_reference),
        productEan13: optStr(d.product_ean13),
        quantity: qty,
        unitPriceTaxExcl: unitExcl,
        unitPriceTaxIncl: unitIncl,
        totalPriceTaxExcl: d.total_price_tax_excl !== undefined ? num(d.total_price_tax_excl) : unitExcl * qty,
        totalPriceTaxIncl: d.total_price_tax_incl !== undefined ? num(d.total_price_tax_incl) : unitIncl * qty,
        taxRate,
      };
      const found = await tx.orderItem.findUnique({ where: { legacyId: dlid }, select: { id: true } });
      if (found) await tx.orderItem.update({ where: { id: found.id }, data: itemData });
      else
        await tx.orderItem.create({
          data: { id: await freeId(tx, "orderItem", dlid), legacyId: dlid, ...itemData },
        });
      stats.itemsUpserted++;
    }

    // Facturas (solo se crean; si el número ya lo usa otra factura, se avisa)
    for (const inv of ctx.invoices) {
      const ilid = num(inv.id);
      if (await tx.invoice.findUnique({ where: { legacyId: ilid }, select: { id: true } })) continue;
      const number = num(inv.number) || ilid;
      if (await tx.invoice.findUnique({ where: { number }, select: { id: true } })) {
        stats.warnings.push(`Pedido #${lid}: factura nº ${number} ya existe en la v2, no se importa`);
        continue;
      }
      await tx.invoice.create({
        data: {
          id: await freeId(tx, "invoice", ilid),
          legacyId: ilid,
          orderId,
          number,
          deliveryNumber: num(inv.delivery_number),
          deliveryDate: optDate(inv.delivery_date),
          totalDiscountTaxExcl: num(inv.total_discount_tax_excl),
          totalDiscountTaxIncl: num(inv.total_discount_tax_incl),
          totalPaidTaxExcl: num(inv.total_paid_tax_excl),
          totalPaidTaxIncl: num(inv.total_paid_tax_incl),
          totalProducts: num(inv.total_products),
          totalProductsWt: num(inv.total_products_wt),
          totalShippingTaxExcl: num(inv.total_shipping_tax_excl),
          totalShippingTaxIncl: num(inv.total_shipping_tax_incl),
          shopAddress: optStr(inv.shop_address),
          note: optStr(inv.note),
          issuedAt: safeDate(inv.date_add),
        },
      });
      stats.invoicesNew++;
    }
  });
}

async function ensureCustomer(tx: Prisma.TransactionClient, psId: number, ctx: Ctx): Promise<number | null> {
  if (!psId) return null;
  const found = await tx.customer.findUnique({ where: { legacyId: psId }, select: { id: true } });
  if (found) return found.id;
  const c = ctx.customersById.get(psId);
  if (!c) return null;

  // Mismo criterio que la migración inicial: si el email ya está usado, se prefija con el id.
  const baseEmail = (str(c.email) || `cliente-${psId}@juguetesmax.local`).trim().toLowerCase();
  const taken = await tx.customer.findUnique({ where: { email: baseEmail }, select: { id: true } });
  const email = taken ? `${psId}.${baseEmail}` : baseEmail;

  const created = await tx.customer.create({
    data: {
      id: await freeId(tx, "customer", psId),
      legacyId: psId,
      firstName: str(c.firstname),
      lastName: str(c.lastname),
      email,
      legacyPasswd: optStr(c.passwd),
      company: optStr(c.company),
      birthday: optDate(c.birthday),
      newsletter: bool(c.newsletter),
      optin: bool(c.optin),
      note: optStr(c.note),
      active: bool(c.active),
      isGuest: bool(c.is_guest),
      deleted: bool(c.deleted),
      createdAt: safeDate(c.date_add),
    },
  });
  stats.customersNew++;
  return created.id;
}

async function ensureAddress(
  tx: Prisma.TransactionClient,
  psId: number,
  customerId: number | null,
  ctx: Ctx
): Promise<number | null> {
  if (!psId) return null;
  const found = await tx.address.findUnique({ where: { legacyId: psId }, select: { id: true } });
  if (found) return found.id;
  const a = ctx.addressesById.get(psId);
  if (!a) return null;

  const created = await tx.address.create({
    data: {
      id: await freeId(tx, "address", psId),
      legacyId: psId,
      customerId,
      alias: str(a.alias) || "Dirección",
      company: optStr(a.company),
      vatNumber: optStr(a.vat_number),
      dni: optStr(a.dni),
      firstName: str(a.firstname),
      lastName: str(a.lastname),
      address1: str(a.address1),
      address2: optStr(a.address2),
      postcode: optStr(a.postcode),
      city: str(a.city),
      stateName: num(a.id_state) ? ctx.stateNames.get(num(a.id_state)) || null : null,
      countryName: ctx.countryNames.get(num(a.id_country)) || "España",
      phone: optStr(a.phone),
      phoneMobile: optStr(a.phone_mobile),
      other: optStr(a.other),
      active: true,
      deleted: bool(a.deleted),
      createdAt: safeDate(a.date_add),
    },
  });
  stats.addressesNew++;
  return created.id;
}

main()
  .catch((err) => {
    console.error("❌ Error en la sincronización:", err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
