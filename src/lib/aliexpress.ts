import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

const API_URL = "https://api-sg.aliexpress.com/sync";
const TOKEN_URL = "https://api-sg.aliexpress.com/rest";

export interface AeConfig {
  appKey: string;
  appSecret: string;
  accessToken: string;
}

// ── Provincias de España (prefijo CP 01..52 -> nombre tienda y nombre oficial AliExpress) ──

export const ES_PROVINCE_BY_ZIP_PREFIX: Record<string, { storeName: string; aeName: string }> = {
  "01": { storeName: "Álava", aeName: "Alava" },
  "02": { storeName: "Albacete", aeName: "Albacete" },
  "03": { storeName: "Alicante", aeName: "Alacant" },
  "04": { storeName: "Almería", aeName: "Almeria" },
  "05": { storeName: "Ávila", aeName: "Avila" },
  "06": { storeName: "Badajoz", aeName: "Badajoz" },
  "07": { storeName: "Illes Balears", aeName: "Balearic Islands" },
  "08": { storeName: "Barcelona", aeName: "Barcelona" },
  "09": { storeName: "Burgos", aeName: "Burgos" },
  "10": { storeName: "Cáceres", aeName: "Caceres" },
  "11": { storeName: "Cádiz", aeName: "Cadiz" },
  "12": { storeName: "Castellón", aeName: "Castello" },
  "13": { storeName: "Ciudad Real", aeName: "Ciudad Real" },
  "14": { storeName: "Córdoba", aeName: "Cordoba" },
  "15": { storeName: "A Coruña", aeName: "A Coruna" },
  "16": { storeName: "Cuenca", aeName: "Cuenca" },
  "17": { storeName: "Girona", aeName: "Girona" },
  "18": { storeName: "Granada", aeName: "Granada" },
  "19": { storeName: "Guadalajara", aeName: "Guadalajara" },
  "20": { storeName: "Gipuzkoa", aeName: "Guipuzcoa" },
  "21": { storeName: "Huelva", aeName: "Huelva" },
  "22": { storeName: "Huesca", aeName: "Huesca" },
  "23": { storeName: "Jaén", aeName: "Jaen" },
  "24": { storeName: "León", aeName: "Leon" },
  "25": { storeName: "Lleida", aeName: "Lleida" },
  "26": { storeName: "La Rioja", aeName: "La Rioja" },
  "27": { storeName: "Lugo", aeName: "Lugo" },
  "28": { storeName: "Madrid", aeName: "Madrid" },
  "29": { storeName: "Málaga", aeName: "Malaga" },
  "30": { storeName: "Murcia", aeName: "Murcia" },
  "31": { storeName: "Navarra", aeName: "Navarra" },
  "32": { storeName: "Ourense", aeName: "Ourense" },
  "33": { storeName: "Asturias", aeName: "Asturias" },
  "34": { storeName: "Palencia", aeName: "Palencia" },
  "35": { storeName: "Las Palmas", aeName: "Las Palmas" },
  "36": { storeName: "Pontevedra", aeName: "Pontevedra" },
  "37": { storeName: "Salamanca", aeName: "Salamanca" },
  "38": { storeName: "Santa Cruz de Tenerife", aeName: "Santa Cruz de Tenerife" },
  "39": { storeName: "Cantabria", aeName: "Cantabria" },
  "40": { storeName: "Segovia", aeName: "Segovia" },
  "41": { storeName: "Sevilla", aeName: "Sevilla" },
  "42": { storeName: "Soria", aeName: "Soria" },
  "43": { storeName: "Tarragona", aeName: "Tarragona" },
  "44": { storeName: "Teruel", aeName: "Teruel" },
  "45": { storeName: "Toledo", aeName: "Toledo" },
  "46": { storeName: "Valencia", aeName: "Valencia" },
  "47": { storeName: "Valladolid", aeName: "Valladolid" },
  "48": { storeName: "Bizkaia", aeName: "Vizcaya" },
  "49": { storeName: "Zamora", aeName: "Zamora" },
  "50": { storeName: "Zaragoza", aeName: "Zaragoza" },
  "51": { storeName: "Ceuta", aeName: "Ceuta" },
  "52": { storeName: "Melilla", aeName: "Melilla" },
};

const COUNTRY_TO_ISO: Record<string, { iso: string; dial: string }> = {
  "espana": { iso: "ES", dial: "+34" },
  "es": { iso: "ES", dial: "+34" },
  "spain": { iso: "ES", dial: "+34" },
  "portugal": { iso: "PT", dial: "+351" },
  "pt": { iso: "PT", dial: "+351" },
  "francia": { iso: "FR", dial: "+33" },
  "fr": { iso: "FR", dial: "+33" },
  "alemania": { iso: "DE", dial: "+49" },
  "de": { iso: "DE", dial: "+49" },
  "italia": { iso: "IT", dial: "+39" },
  "it": { iso: "IT", dial: "+39" },
  "reino unido": { iso: "GB", dial: "+44" },
  "gb": { iso: "GB", dial: "+44" },
  "paises bajos": { iso: "NL", dial: "+31" },
  "belgica": { iso: "BE", dial: "+32" },
  "estados unidos": { iso: "US", dial: "+1" },
  "mexico": { iso: "MX", dial: "+52" },
};

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

/**
 * Convierte cualquier texto (nombre, dirección, ciudad, provincia) a caracteres ASCII puros
 * exigidos por AliExpress Dropshipping API (evita [B_DROPSHIPPER_DELIVERY_ADDRESS_VALIDATE_FAIL] Please use English only).
 */
export function toAliExpressEnglishAscii(input?: string | null): string {
  if (!input) return "";
  return input
    .replace(/[º°]/g, "o")
    .replace(/ª/g, "a")
    .replace(/ñ/g, "n")
    .replace(/Ñ/g, "N")
    .replace(/ç/g, "c")
    .replace(/Ç/g, "C")
    .replace(/\b[Cc]\s*\/\s*/g, "Calle ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .,-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface AeFormattedAddress {
  contact_person: string;
  full_name: string;
  country: string;
  province: string;
  city: string;
  address: string;
  address2?: string;
  zip: string;
  mobile_no: string;
  phone_country: string;
  cpf?: string;
  tax_number?: string;
  locale: string;
  warnings: string[];
}

/**
 * Normaliza la dirección del cliente de la tienda al formato exacto requerido por AliExpress API
 * (aliexpress.ds.order.create / aliexpress.trade.buy.placeorder).
 */
export function formatAddressForAliExpress(addr: {
  firstName?: string | null;
  lastName?: string | null;
  address1?: string | null;
  address2?: string | null;
  postcode?: string | null;
  city?: string | null;
  stateName?: string | null;
  countryName?: string | null;
  phone?: string | null;
  phoneMobile?: string | null;
  dni?: string | null;
} | null | undefined): AeFormattedAddress {
  const warnings: string[] = [];
  if (!addr) {
    return {
      contact_person: "",
      full_name: "",
      country: "ES",
      province: "",
      city: "",
      address: "",
      zip: "",
      mobile_no: "",
      phone_country: "+34",
      locale: "es_ES",
      warnings: ["El pedido no tiene dirección de entrega."],
    };
  }

  const fullName = toAliExpressEnglishAscii(`${addr.firstName || ""} ${addr.lastName || ""}`);
  if (!fullName) warnings.push("Falta el nombre del destinatario.");

  const rawCountry = stripAccents(addr.countryName || "España").toLowerCase();
  const countryInfo = COUNTRY_TO_ISO[rawCountry] || { iso: "ES", dial: "+34" };

  const zip = (addr.postcode || "").replace(/\s+/g, "").trim();
  if (countryInfo.iso === "ES" && !/^\d{5}$/.test(zip)) {
    warnings.push(`Código postal español inusual («${zip || "vacío"}»): debe tener 5 dígitos.`);
  }

  // Resolver provincia oficial de AliExpress para España
  let province = toAliExpressEnglishAscii(addr.stateName || "");
  if (countryInfo.iso === "ES") {
    const prefix = zip.slice(0, 2);
    const byZip = ES_PROVINCE_BY_ZIP_PREFIX[prefix];
    if (byZip) {
      province = byZip.aeName;
    } else if (province) {
      const normProv = stripAccents(province).toLowerCase();
      const found = Object.values(ES_PROVINCE_BY_ZIP_PREFIX).find(
        (p) =>
          stripAccents(p.storeName).toLowerCase() === normProv ||
          stripAccents(p.aeName).toLowerCase() === normProv
      );
      province = found ? found.aeName : toAliExpressEnglishAscii(province);
    } else {
      warnings.push("Falta la provincia y no se pudo deducir del código postal.");
    }
  } else if (!province) {
    province = toAliExpressEnglishAscii(addr.city || "");
  }

  const city = toAliExpressEnglishAscii(addr.city || "");
  if (!city) warnings.push("Falta la ciudad.");

  const address1 = toAliExpressEnglishAscii(addr.address1 || "");
  const address2 = toAliExpressEnglishAscii(addr.address2 || "");
  if (!address1) warnings.push("Falta la calle y número.");

  // Limpiar teléfono (quitar +34, 0034, 0 inicial en móviles españoles de 10 dígitos, espacios, guiones)
  const rawPhone = (addr.phoneMobile || addr.phone || "").trim();
  let digits = rawPhone.replace(/[^\d+]/g, "");
  let phoneCountry = countryInfo.dial;
  if (digits.startsWith("+34")) digits = digits.slice(3);
  else if (digits.startsWith("0034")) digits = digits.slice(4);
  else if (digits.startsWith("34") && digits.length === 11) digits = digits.slice(2);
  else if (digits.startsWith("+")) {
    const m = digits.match(/^(\+\d{1,3})(\d{6,14})$/);
    if (m) {
      phoneCountry = m[1];
      digits = m[2];
    }
  }
  digits = digits.replace(/\D/g, "");
  if (countryInfo.iso === "ES" && digits.length === 10 && /^0[6789]/.test(digits)) {
    digits = digits.slice(1);
  }
  if (!digits || digits.length < 7) {
    warnings.push(`Teléfono incompleto («${rawPhone || "vacío"}»): AliExpress exige móvil válido.`);
  }

  const dni = (addr.dni || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (countryInfo.iso === "ES" && ["35", "38", "51", "52"].includes(zip.slice(0, 2)) && !dni) {
    warnings.push("Envío a Canarias/Ceuta/Melilla: se recomienda incluir DNI/NIF para aduanas.");
  }

  const isBrazil = countryInfo.iso === "BR";
  const isChile = countryInfo.iso === "CL";

  return {
    contact_person: fullName,
    full_name: fullName,
    country: countryInfo.iso,
    province,
    city,
    address: address1,
    ...(address2 ? { address2 } : {}),
    zip,
    mobile_no: digits,
    phone_country: phoneCountry,
    ...(isBrazil && dni ? { cpf: dni.replace(/\D/g, "") } : {}),
    ...(isChile && dni ? { tax_number: dni } : {}),
    locale: "es_ES",
    warnings,
  };
}

// ── Settings (encrypted in DB) ──────────────────────────────────────

export async function getAeConfig(): Promise<AeConfig | null> {
  const row = await prisma.aliExpressSetting.findUnique({ where: { id: 1 } });
  if (!row?.appKey || !row?.appSecretEnc || !row?.accessTokenEnc) return null;
  return {
    appKey: row.appKey,
    appSecret: decryptSecret(row.appSecretEnc),
    accessToken: decryptSecret(row.accessTokenEnc),
  };
}

export async function saveAeSettings(input: {
  appKey: string;
  appSecret: string;
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  updatedBy?: string;
}) {
  const data: Record<string, unknown> = {
    appKey: input.appKey,
    appSecretEnc: encryptSecret(input.appSecret),
    updatedBy: input.updatedBy,
  };
  if (input.accessToken) data.accessTokenEnc = encryptSecret(input.accessToken);
  if (input.refreshToken) data.refreshTokenEnc = encryptSecret(input.refreshToken);
  if (input.tokenExpiresAt) data.tokenExpiresAt = input.tokenExpiresAt;

  await prisma.aliExpressSetting.upsert({
    where: { id: 1 },
    create: { id: 1, ...data } as any,
    update: data,
  });
}

export async function getAeSettingsForUI() {
  const row = await prisma.aliExpressSetting.findUnique({ where: { id: 1 } });
  if (!row) return { configured: false, appKey: "", hasSecret: false, hasToken: false, tokenExpiresAt: null };
  return {
    configured: Boolean(row.appKey && row.appSecretEnc),
    appKey: row.appKey || "",
    hasSecret: Boolean(row.appSecretEnc),
    hasToken: Boolean(row.accessTokenEnc),
    tokenExpiresAt: row.tokenExpiresAt,
  };
}

// ── HMAC-SHA256 signature ───────────────────────────────────────────

function sign(params: Record<string, string>, secret: string): string {
  const sorted = Object.keys(params).sort();
  const base = sorted.map((k) => `${k}${params[k]}`).join("");
  return crypto.createHmac("sha256", secret).update(base).digest("hex").toUpperCase();
}

// ── Generic API call ────────────────────────────────────────────────

async function callApi<T = unknown>(cfg: AeConfig, method: string, params: Record<string, string> = {}): Promise<T> {
  const sys: Record<string, string> = {
    app_key: cfg.appKey,
    method,
    sign_method: "sha256",
    timestamp: Date.now().toString(),
    format: "json",
    v: "2.0",
    session: cfg.accessToken,
    ...params,
  };
  sys.sign = sign(sys, cfg.appSecret);

  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(sys).toString(),
  });
  if (!res.ok) throw new Error(`AliExpress API ${res.status}: ${await res.text()}`);
  const json = await res.json();

  if (json?.error_response) {
    const e = json.error_response;
    throw new Error(`AliExpress [${e.code}] ${e.msg || e.sub_msg || JSON.stringify(e)}`);
  }
  const respKey = Object.keys(json).find((k) => k.endsWith("_response"));
  const data = respKey ? json[respKey] : json;
  if (data?.error_response) {
    const e = data.error_response;
    throw new Error(`AliExpress [${e.code}] ${e.msg || e.sub_msg || JSON.stringify(e)}`);
  }
  return data as T;
}

// ── OAuth ───────────────────────────────────────────────────────────

export function getAuthUrl(appKey: string, redirectUri: string, state?: string): string {
  const base = `https://api-sg.aliexpress.com/oauth/authorize?response_type=code&force_auth=true&redirect_uri=${encodeURIComponent(redirectUri)}&client_id=${encodeURIComponent(appKey)}`;
  return state ? `${base}&state=${encodeURIComponent(state)}` : base;
}

function signWithPath(apiPath: string, params: Record<string, string>, secret: string): string {
  const sorted = Object.keys(params).sort();
  const base = apiPath + sorted.map((k) => `${k}${params[k]}`).join("");
  return crypto.createHmac("sha256", secret).update(base).digest("hex").toUpperCase();
}

export async function exchangeCode(appKey: string, appSecret: string, code: string) {
  const requestToken = async (withPath: boolean) => {
    const params: Record<string, string> = {
      app_key: appKey,
      sign_method: "sha256",
      timestamp: Date.now().toString(),
      code,
    };
    params.sign = withPath
      ? signWithPath("/auth/token/create", params, appSecret)
      : sign(params, appSecret);

    const res = await fetch(`${TOKEN_URL}/auth/token/create`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString(),
    });
    if (!res.ok) throw new Error(`Token exchange failed: ${res.status}`);
    return res.json();
  };

  let json = await requestToken(true);
  if (json.code === "IncompleteSignature" || json.error_response?.code === "IncompleteSignature") {
    json = await requestToken(false);
  }
  if (json.error_response) throw new Error(json.error_response.msg || JSON.stringify(json.error_response));
  if (!json.access_token) throw new Error(json.message || json.msg || JSON.stringify(json));
  return {
    accessToken: json.access_token as string,
    refreshToken: json.refresh_token as string,
    expiresAt: json.expire_time ? new Date(Number(json.expire_time)) : null,
  };
}

// ── Orders & Tracking (Dropshipping API v2) ─────────────────────────

export interface AeOrder {
  orderId: string;
  orderStatus: string;
  productName: string;
  productImage?: string;
  quantity: number;
  totalPrice: string;
  currency: string;
  createdAt: string;
  trackingId?: string;
  carrierName?: string;
  trackingUrl?: string;
  logisticsStatus?: string;
}

/**
 * Consulta el detalle de un pedido en AliExpress por su ID principal.
 * Usa aliexpress.ds.trade.order.get (y fallback a aliexpress.trade.new.redefining.findorderbyid).
 */
export async function getOrderDetail(cfg: AeConfig, orderId: string) {
  const cleanId = orderId.trim();
  let o: any = null;

  try {
    const res = await callApi<any>(cfg, "aliexpress.ds.trade.order.get", {
      single_order_query: JSON.stringify({ order_id: Number(cleanId) || cleanId }),
      order_id: cleanId,
    });
    o = res?.result || res;
  } catch {
    try {
      const res2 = await callApi<any>(cfg, "aliexpress.trade.new.redefining.findorderbyid", {
        param1: JSON.stringify({ order_id: Number(cleanId) || cleanId }),
      });
      o = res2?.result || res2?.target || res2;
    } catch {
      o = null;
    }
  }

  const logListRaw =
    o?.logistics_info_list?.ae_order_logistics_info ||
    o?.logistics_info_list?.aeop_order_logistics_info ||
    o?.logistics_info_list?.logistics_info_list ||
    o?.logistics_info_list ||
    [];
  const logList = Array.isArray(logListRaw) ? logListRaw : [logListRaw];
  const firstLog = logList.find((x: any) => x?.logistics_no) || logList[0] || {};

  const childRaw =
    o?.child_order_list?.ae_child_order_info ||
    o?.child_order_list?.aeop_child_order_info ||
    o?.child_order_list?.child_order_list ||
    o?.product_list?.product_list_item ||
    [];
  const children = Array.isArray(childRaw) ? childRaw : [childRaw];
  const firstChild = children[0] || {};

  return {
    orderId: cleanId,
    orderStatus: (o?.order_status || "UNKNOWN") as string,
    logisticsStatus: (o?.logistics_status || firstLog?.logistics_status || null) as string | null,
    trackingId: (firstLog?.logistics_no || null) as string | null,
    carrierName: (firstLog?.logistics_service || firstLog?.logistics_company || null) as string | null,
    productName: (firstChild?.product_name || o?.product_name || "") as string,
    productImage: (firstChild?.product_img_url || firstChild?.product_img || undefined) as string | undefined,
    quantity: Number(firstChild?.product_count || 1),
    totalPrice: String(o?.order_amount?.amount || o?.pay_amount?.amount || o?.total_price || "0"),
    currency: String(o?.order_amount?.currency_code || o?.pay_amount?.currency_code || "EUR"),
    createdAt: String(o?.gmt_create || o?.create_date || ""),
  };
}

/**
 * Consulta el número de seguimiento, transportista y enlace de seguimiento en AliExpress.
 * Prueba en orden:
 *  1) aliexpress.ds.order.tracking.get (oficial Dropshipping v2)
 *  2) aliexpress.ds.trade.order.get (detalle logístico del pedido)
 *  3) aliexpress.logistics.ds.trackinginfo.query (consulta ESCROW)
 */
export async function getTracking(cfg: AeConfig, orderId: string) {
  const cleanId = orderId.trim();

  // 1) aliexpress.ds.order.tracking.get
  try {
    const res = await callApi<any>(cfg, "aliexpress.ds.order.tracking.get", {
      ae_order_id: cleanId,
      language: "es_ES",
    });
    const r = res?.result || res;
    const linesRaw =
      r?.data?.tracking_detail_line_list?.tracking_detail ||
      r?.data?.tracking_detail_line_list ||
      r?.tracking_detail_line_list ||
      [];
    const lines = Array.isArray(linesRaw) ? linesRaw : [linesRaw];
    const line = lines.find((x: any) => x?.mail_no || x?.logistics_no) || lines[0];
    const trackingId = String(line?.mail_no || line?.logistics_no || r?.data?.mail_no || "").trim();
    if (trackingId) {
      const carrierName = String(line?.carrier_name || line?.logistics_company || "Cainiao").trim();
      const nodesRaw = line?.detail_node_list?.detail_node || [];
      const nodes = Array.isArray(nodesRaw) ? nodesRaw : [nodesRaw];
      const latestNode = nodes[0];
      const latestEvent = latestNode
        ? [latestNode.tracking_name, latestNode.tracking_detail_desc].filter(Boolean).join(": ")
        : undefined;
      const trackingUrl = `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(trackingId)}&otherMailNoList=`;
      return { trackingId, carrierName, trackingUrl, latestEvent };
    }
  } catch {
    // Continuar con el siguiente método
  }

  // 2) aliexpress.ds.trade.order.get
  try {
    const detail = await getOrderDetail(cfg, cleanId);
    if (detail.trackingId) {
      const trackingId = detail.trackingId.trim();
      const carrierName = detail.carrierName || "Cainiao";
      const trackingUrl = `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(trackingId)}&otherMailNoList=`;
      return { trackingId, carrierName, trackingUrl };
    }
  } catch {
    // Continuar con el siguiente método
  }

  // 3) aliexpress.logistics.ds.trackinginfo.query
  try {
    const result = await callApi<any>(cfg, "aliexpress.logistics.ds.trackinginfo.query", {
      out_ref: cleanId,
      origin: "ESCROW",
      to_area: "ES",
      service_name: "CAINIAO_STANDARD",
      logistics_no: cleanId,
    });
    const info = result?.result || result;
    const itemsRaw = info?.tracking_info_list?.tracking_info_list || info?.details?.details || [];
    const items = Array.isArray(itemsRaw) ? itemsRaw : [itemsRaw];
    const first = items.find((x: any) => x?.logistics_no) || items[0];
    if (first?.logistics_no) {
      const trackingId = String(first.logistics_no).trim();
      return {
        trackingId,
        carrierName: String(first.logistics_company || "Cainiao"),
        trackingUrl: String(
          first.tracking_url ||
            info?.official_website ||
            `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(trackingId)}&otherMailNoList=`
        ),
      };
    }
  } catch {
    // Sin tracking disponible
  }

  return null;
}

/**
 * Lista los pedidos vinculados a AliExpress en la tienda y consulta su estado/tracking en vivo.
 */
export async function listOrders(
  cfg: AeConfig,
  opts: { page?: number; pageSize?: number; status?: string } = {}
): Promise<{ orders: AeOrder[]; total: number }> {
  const page = Math.max(1, opts.page || 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize || 20));

  const storeOrders = await prisma.order.findMany({
    where: { supplierOrderId: { not: null } },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      items: { take: 1 },
    },
  });
  const total = await prisma.order.count({ where: { supplierOrderId: { not: null } } });

  const results: AeOrder[] = [];
  for (const so of storeOrders) {
    const aeIds = (so.supplierOrderId || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const aeId of aeIds) {
      const detail = await getOrderDetail(cfg, aeId).catch(() => null);
      const tr = !detail?.trackingId ? await getTracking(cfg, aeId).catch(() => null) : null;
      const liveTrack = detail?.trackingId || tr?.trackingId || undefined;
      const liveCarrier = detail?.carrierName || tr?.carrierName || undefined;
      const trackingId = liveTrack || so.supplierTrackingNumber || undefined;
      const carrierName = liveCarrier || so.supplierCarrier || undefined;
      if (liveTrack && (!so.supplierTrackingNumber || !so.shippingNumber)) {
        const trackingUrl = tr?.trackingUrl || `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(liveTrack)}&otherMailNoList=`;
        await prisma.order.update({
          where: { id: so.id },
          data: {
            supplierTrackingNumber: liveTrack,
            supplierCarrier: carrierName || "Cainiao",
            supplierTrackingUrl: trackingUrl,
            shippingNumber: so.shippingNumber?.trim() ? so.shippingNumber : liveTrack,
          },
        }).catch(() => null);
      }
      results.push({
        orderId: aeId,
        orderStatus: detail?.orderStatus && detail.orderStatus !== "UNKNOWN" ? detail.orderStatus : (trackingId ? "WAIT_BUYER_ACCEPT_GOODS" : "WAIT_SELLER_SEND_GOODS"),
        productName: detail?.productName || so.items[0]?.productName || `Pedido ${so.reference}`,
        productImage: detail?.productImage,
        quantity: detail?.quantity || so.items[0]?.quantity || 1,
        totalPrice: detail?.totalPrice && detail.totalPrice !== "0" ? detail.totalPrice : Number(so.totalPaidTaxIncl).toFixed(2),
        currency: detail?.currency || "EUR",
        createdAt: detail?.createdAt || so.createdAt.toISOString().slice(0, 10),
        trackingId,
        carrierName,
        logisticsStatus: detail?.logisticsStatus || undefined,
      });
    }
  }

  return {
    total,
    orders: opts.status ? results.filter((r) => r.orderStatus === opts.status) : results,
  };
}

// ── Product Details (Dropshipping) ──────────────────────────────────

export interface AeProductVariant {
  skuId: string;
  skuAttr: string;
  price: number;
  originalPrice: number;
  currency: string;
  stock: number;
  available: boolean;
  attributes: { group: string; value: string }[];
  image?: string;
}

export interface AeProductDetail {
  id: string;
  title: string;
  description: string;
  images: string[];
  price: number;
  originalPrice: number;
  currency: string;
  stock: number;
  available: boolean;
  variants: AeProductVariant[];
}

export async function getProductDetail(
  cfg: AeConfig,
  productId: string,
  shipToCountry = "ES",
  currency = "EUR"
): Promise<AeProductDetail> {
  const result = await callApi<any>(cfg, "aliexpress.ds.product.get", {
    product_id: productId,
    ship_to_country: shipToCountry,
    target_currency: currency,
    target_language: "es",
  });

  const res = result?.result || result;
  if (!res || !res.ae_item_base_info_dto) {
    throw new Error(`Producto no encontrado en AliExpress (ID: ${productId})`);
  }

  const base = res.ae_item_base_info_dto;
  const multi = res.ae_multimedia_info_dto;
  const skusRaw = res.ae_item_sku_info_dtos?.ae_item_sku_info_d_t_o || [];
  const skuList: any[] = Array.isArray(skusRaw) ? skusRaw : [skusRaw];

  const images = (multi?.image_urls || "")
    .split(";")
    .map((s: string) => s.trim())
    .filter((s: string) => /^https?:/i.test(s));

  const variants: AeProductVariant[] = skuList.map((s) => {
    const rawProps = s.ae_sku_property_dtos?.ae_sku_property_d_t_o || [];
    const propsList: any[] = Array.isArray(rawProps) ? rawProps : [rawProps];
    const attributes = propsList
      .filter((p: any) => p && (p.sku_property_name || p.sku_property_value))
      .map((p: any) => ({
        group: String(p.sku_property_name || "Opción").trim(),
        value: String(p.property_value_definition_name || p.sku_property_value || "").trim(),
      }));

    let skuImg = String(propsList.find((p: any) => p?.sku_image)?.sku_image || s?.sku_image || "").trim();
    if (skuImg.startsWith("//")) skuImg = "https:" + skuImg;
    if (!skuImg && images[0]) skuImg = images[0];
    const offerPrice = Number(s.offer_sale_price || s.sku_price || 0);
    const origPrice = Number(s.sku_price || offerPrice);
    const stock = Number(s.sku_available_stock || 0);

    return {
      skuId: String(s.sku_id || ""),
      skuAttr: String(s.sku_attr || s.id || ""),
      price: Math.round(offerPrice * 100) / 100,
      originalPrice: Math.round(origPrice * 100) / 100,
      currency: currency.toUpperCase(),
      stock,
      available: stock > 0,
      attributes: attributes.length ? attributes : [{ group: "Opción", value: String(s.sku_id || "1") }],
      image: skuImg && /^https?:/i.test(skuImg) ? skuImg : undefined,
    };
  });

  const validVariants = variants.filter((v) => v.price > 0);
  const availableVariants = validVariants.filter((v) => v.available);
  const cheapest = (availableVariants.length ? availableVariants : validVariants).sort((a, b) => a.price - b.price)[0];
  const totalStock = variants.reduce((acc, v) => acc + (v.stock || 0), 0);

  return {
    id: String(base.product_id || productId),
    title: String(base.subject || "").trim(),
    description: String(base.detail || "").trim(),
    images,
    price: cheapest ? cheapest.price : 0,
    originalPrice: cheapest ? cheapest.originalPrice : 0,
    currency: currency.toUpperCase(),
    stock: totalStock,
    available: totalStock > 0,
    variants,
  };
}

// ── Crear pedido en AliExpress (Dropshipping Order Create) ──────────

export function extractAliExpressProductId(sourceUrl?: string | null): string | null {
  if (!sourceUrl) return null;
  const m = sourceUrl.match(/\/item\/(\d{8,20})\.html/i) || sourceUrl.match(/(\d{10,20})/);
  return m ? m[1] : null;
}

export interface AeShippingOption {
  serviceName: string;
  shippingCost: number;
  estimatedDelivery?: string;
}

function parseFreightAmount(item: any): number {
  if (!item) return 0;
  const f = item.freight || item.freight_amount || item;
  if (f?.amount != null && !Number.isNaN(Number(f.amount))) {
    return Math.round(Number(f.amount) * 100) / 100;
  }
  if (f?.cent != null && !Number.isNaN(Number(f.cent))) {
    return Math.round(Number(f.cent)) / 100;
  }
  return 0;
}

async function resolveShippingOption(
  cfg: AeConfig,
  productId: string,
  skuId: string,
  quantity: number,
  countryCode = "ES"
): Promise<AeShippingOption> {
  try {
    const res = await callApi<any>(cfg, "aliexpress.logistics.buyer.freight.calculate", {
      param_aeop_freight_calculate_for_buyer_d_t_o: JSON.stringify({
        country_code: countryCode,
        product_id: Number(productId),
        product_num: quantity,
        send_goods_country_code: "CN",
        sku_id: skuId,
        price_currency: "EUR",
      }),
    });
    const listRaw =
      res?.result?.aeop_freight_calculate_result_for_buyer_d_t_o_list
        ?.aeop_freight_calculate_result_for_buyer_dto || [];
    const list = Array.isArray(listRaw) ? listRaw : [listRaw];
    const withTracking = list.find((s: any) => String(s?.tracking_available) === "true" && s?.service_name);
    const chosen = withTracking || list.find((s: any) => s?.service_name);
    if (chosen?.service_name) {
      return {
        serviceName: String(chosen.service_name),
        shippingCost: parseFreightAmount(chosen),
        estimatedDelivery: chosen.estimated_delivery_time ? String(chosen.estimated_delivery_time) : undefined,
      };
    }
  } catch {
    // Fallback a CAINIAO_STANDARD
  }
  return { serviceName: "CAINIAO_STANDARD", shippingCost: 0 };
}

async function resolveShippingService(
  cfg: AeConfig,
  productId: string,
  skuId: string,
  quantity: number,
  countryCode = "ES"
): Promise<string> {
  const opt = await resolveShippingOption(cfg, productId, skuId, quantity, countryCode);
  return opt.serviceName;
}

export interface AeOrderCostLine {
  productId: string;
  productTitle: string;
  skuAttr: string;
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  shippingCost: number;
  serviceName: string;
  estimatedDelivery?: string;
}

export interface AeOrderCostEstimate {
  productsTotal: number;
  shippingTotal: number;
  grandTotal: number;
  currency: string;
  lines: AeOrderCostLine[];
}

export async function calculateAliExpressOrderCost(
  cfg: AeConfig,
  products: Array<{ url: string; selections: Array<{ skuAttr: string; quantity: number }> }>,
  countryCode = "ES"
): Promise<AeOrderCostEstimate> {
  const lines: AeOrderCostLine[] = [];
  for (const prod of products) {
    const productId = extractAliExpressProductId(prod.url.trim());
    if (!productId) {
      throw new Error(`Enlace de producto de AliExpress no válido: ${prod.url}`);
    }
    const detail = await getProductDetail(cfg, productId, countryCode, "EUR");
    for (const sel of prod.selections) {
      if (!sel.skuAttr || sel.quantity < 1) continue;
      const variant = detail.variants.find((v) => v.skuAttr === sel.skuAttr || v.skuId === sel.skuAttr);
      if (!variant) {
        throw new Error(`La opción seleccionada (${sel.skuAttr}) no existe en el producto ${productId}.`);
      }
      const shipping = await resolveShippingOption(cfg, productId, variant.skuId, sel.quantity, countryCode);
      const unitPrice = Math.round(Number(variant.price || 0) * 100) / 100;
      const subtotal = Math.round(unitPrice * sel.quantity * 100) / 100;
      lines.push({
        productId,
        productTitle: detail.title,
        skuAttr: variant.skuAttr,
        variantLabel: variant.attributes.map((a) => a.value).join(" / "),
        quantity: sel.quantity,
        unitPrice,
        subtotal,
        shippingCost: shipping.shippingCost,
        serviceName: shipping.serviceName,
        estimatedDelivery: shipping.estimatedDelivery,
      });
    }
  }
  const productsTotal = Math.round(lines.reduce((acc, l) => acc + l.subtotal, 0) * 100) / 100;
  const shippingTotal = Math.round(lines.reduce((acc, l) => acc + l.shippingCost, 0) * 100) / 100;
  const grandTotal = Math.round((productsTotal + shippingTotal) * 100) / 100;
  return {
    productsTotal,
    shippingTotal,
    grandTotal,
    currency: "EUR",
    lines,
  };
}

/**
 * Toma los datos de envío y productos de un pedido de la tienda y crea el pedido en AliExpress por API.
 */
export async function createAliExpressOrderFromStore(
  cfg: AeConfig,
  storeOrderId: number,
  overrides?: {
    customUrl?: string;
    skuAttr?: string;
    /** Varias opciones/modelos del mismo producto (URL personalizada), cada una con su cantidad. */
    selections?: Array<{ skuAttr: string; quantity: number }>;
    /** Varios productos de AliExpress distintos, cada uno con sus opciones y cantidades. */
    products?: Array<{ url: string; selections: Array<{ skuAttr: string; quantity: number }> }>;
    addressOverride?: Partial<AeFormattedAddress>;
  }
) {
  const order = await prisma.order.findUnique({
    where: { id: storeOrderId },
    include: {
      deliveryAddress: true,
      items: {
        include: {
          product: { select: { id: true, name: true, sku: true, sourceUrl: true } },
          variant: {
            include: {
              attributes: {
                include: {
                  attributeValue: { select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!order) throw new Error("Pedido no encontrado en la tienda.");
  const formattedAddr = {
    ...formatAddressForAliExpress(order.deliveryAddress),
    ...(overrides?.addressOverride || {}),
  };
  if (!formattedAddr.contact_person || !formattedAddr.address || !formattedAddr.zip || !formattedAddr.mobile_no) {
    throw new Error(`Faltan datos obligatorios en la dirección del cliente: ${formattedAddr.warnings.join(" ")}`);
  }

  const productItems: Array<{
    product_id: number;
    product_count: number;
    sku_attr: string;
    logistics_service_name: string;
    order_memo: string;
  }> = [];

  const orderMemo = "Dropshipping order - please do not include invoices or promotions. Thank you!";
  const explicitProducts = (overrides?.products || []).filter((p) => p.url?.trim() && p.selections?.length);
  const selections = (overrides?.selections || []).filter((s) => s.skuAttr && s.quantity > 0);
  const coveredProductIds = new Set<string>();

  if (explicitProducts.length > 0) {
    for (const prod of explicitProducts) {
      const pid = extractAliExpressProductId(prod.url.trim());
      if (!pid) {
        throw new Error(`Enlace de producto de AliExpress no válido: ${prod.url}`);
      }
      coveredProductIds.add(pid);
      const prodDetail = await getProductDetail(cfg, pid, formattedAddr.country, "EUR");
      for (const sel of prod.selections) {
        if (!sel.skuAttr || sel.quantity < 1) continue;
        const variant = prodDetail.variants.find((v) => v.skuAttr === sel.skuAttr || v.skuId === sel.skuAttr);
        if (!variant) {
          throw new Error(`La opción seleccionada (${sel.skuAttr}) ya no existe en el producto ${pid}.`);
        }
        const serviceName = await resolveShippingService(
          cfg,
          pid,
          variant.skuId,
          sel.quantity,
          formattedAddr.country
        );
        productItems.push({
          product_id: Number(pid),
          product_count: sel.quantity,
          sku_attr: variant.skuAttr,
          logistics_service_name: serviceName,
          order_memo: orderMemo,
        });
      }
    }
  } else if (selections.length) {
    // Selección múltiple de opciones desde el panel: una línea por opción elegida del producto indicado.
    const selectionsProductId = extractAliExpressProductId(overrides?.customUrl?.trim());
    if (!selectionsProductId) {
      throw new Error("Indica el enlace del producto de AliExpress para las opciones seleccionadas.");
    }
    coveredProductIds.add(selectionsProductId);
    const prodDetail = await getProductDetail(cfg, selectionsProductId, formattedAddr.country, "EUR");
    for (const sel of selections) {
      const variant = prodDetail.variants.find((v) => v.skuAttr === sel.skuAttr || v.skuId === sel.skuAttr);
      if (!variant) {
        throw new Error(`La opción seleccionada (${sel.skuAttr}) ya no existe en el producto ${selectionsProductId}.`);
      }
      const serviceName = await resolveShippingService(
        cfg,
        selectionsProductId,
        variant.skuId,
        sel.quantity,
        formattedAddr.country
      );
      productItems.push({
        product_id: Number(selectionsProductId),
        product_count: sel.quantity,
        sku_attr: variant.skuAttr,
        logistics_service_name: serviceName,
        order_memo: orderMemo,
      });
    }
  }

  for (const item of order.items) {
    const effectiveUrl = overrides?.customUrl?.trim() || item.product?.sourceUrl;
    const aeProductId = extractAliExpressProductId(effectiveUrl);
    if (!aeProductId) continue;
    if (overrides?.customUrl?.trim() && item.product?.id && !item.product.sourceUrl) {
      await prisma.product.update({
        where: { id: item.product.id },
        data: { sourceUrl: `https://es.aliexpress.com/item/${aeProductId}.html` },
      }).catch(() => null);
    }
    // Ya cubierto por las opciones elegidas a mano en el panel
    if (coveredProductIds.has(aeProductId) || explicitProducts.length > 0) continue;

    const prodDetail = await getProductDetail(cfg, aeProductId, formattedAddr.country, "EUR");
    if (!prodDetail.variants.length) {
      throw new Error(`El producto ${aeProductId} no tiene variantes activas en AliExpress.`);
    }

    // Si el admin eligió explícitamente un skuAttr en el panel, usar ese; si no, emparejar por atributo
    let chosenVariant =
      (overrides?.skuAttr && prodDetail.variants.find((v) => v.skuAttr === overrides.skuAttr || v.skuId === overrides.skuAttr)) ||
      prodDetail.variants[0];
    const rawSku = (item.productReference || item.variant?.sku || item.product?.sku || "").trim();
    const skuOptionHint = rawSku.startsWith("AE-") ? rawSku.split("-").slice(2).join("-").toLowerCase() : "";
    const itemAttrValues = [
      ...(skuOptionHint ? [skuOptionHint] : []),
      ...(item.variant?.attributes || []).map((a) => stripAccents(a.attributeValue.name).toLowerCase()),
    ];
    if (!overrides?.skuAttr && prodDetail.variants.length > 1 && itemAttrValues.length > 0) {
      const matched = prodDetail.variants.find((v) =>
        v.attributes.some((va) =>
          itemAttrValues.some(
            (iv) =>
              stripAccents(va.value).toLowerCase().includes(iv) ||
              iv.includes(stripAccents(va.value).toLowerCase())
          )
        )
      );
      if (matched) chosenVariant = matched;
    }

    const serviceName = await resolveShippingService(
      cfg,
      aeProductId,
      chosenVariant.skuId,
      item.quantity,
      formattedAddr.country
    );

    productItems.push({
      product_id: Number(aeProductId),
      product_count: item.quantity,
      sku_attr: chosenVariant.skuAttr,
      logistics_service_name: serviceName,
      order_memo: orderMemo,
    });
  }

  if (productItems.length === 0) {
    throw new Error("Ningún producto de este pedido tiene vinculada una URL de AliExpress (sourceUrl).");
  }

  const cleanContact = toAliExpressEnglishAscii(formattedAddr.contact_person || formattedAddr.full_name);
  const cleanAddress1 = toAliExpressEnglishAscii(formattedAddr.address);
  const cleanAddress2 = toAliExpressEnglishAscii(formattedAddr.address2);
  const cleanCity = toAliExpressEnglishAscii(formattedAddr.city);
  const cleanProvince = toAliExpressEnglishAscii(formattedAddr.province);
  let cleanMobile = String(formattedAddr.mobile_no || "").replace(/\D/g, "");
  if (formattedAddr.country === "ES" && cleanMobile.length === 10 && /^0[6789]/.test(cleanMobile)) {
    cleanMobile = cleanMobile.slice(1);
  }

  const placeOrderDto = {
    logistics_address: {
      address: cleanAddress1,
      ...(cleanAddress2 ? { address2: cleanAddress2 } : {}),
      city: cleanCity,
      contact_person: cleanContact,
      country: formattedAddr.country,
      full_name: cleanContact,
      locale: formattedAddr.locale,
      mobile_no: cleanMobile,
      phone_country: formattedAddr.phone_country,
      province: cleanProvince,
      zip: String(formattedAddr.zip || "").replace(/\s+/g, "").trim(),
      // IMPORTANTE: AliExpress únicamente admite y valida `cpf` cuando el destino es Brasil (BR).
      // Si se envía `cpf` para España (ES) u otros países, la API rechaza el pedido con:
      // "[B_DROPSHIPPER_DELIVERY_ADDRESS_VALIDATE_FAIL] Incorrect CPF, please try again".
      ...(formattedAddr.country === "BR" && formattedAddr.cpf
        ? { cpf: String(formattedAddr.cpf).replace(/\D/g, "") }
        : {}),
      ...(formattedAddr.country === "CL" && formattedAddr.tax_number
        ? { tax_number: formattedAddr.tax_number }
        : {}),
    },
    product_items: productItems,
  };

  const payload = {
    param_place_order_request4_open_api_d_t_o: JSON.stringify(placeOrderDto),
  };

  let res: any;
  try {
    res = await callApi<any>(cfg, "aliexpress.ds.order.create", payload);
  } catch {
    res = await callApi<any>(cfg, "aliexpress.trade.buy.placeorder", payload);
  }

  const r = res?.result || res;
  if (r?.is_success === false || r?.error_code) {
    throw new Error(`AliExpress rechazó crear el pedido: [${r.error_code || "ERR"}] ${r.error_msg || JSON.stringify(r)}`);
  }

  const orderListRaw = r?.order_list?.number || r?.order_list || [];
  const orderIds = (Array.isArray(orderListRaw) ? orderListRaw : [orderListRaw])
    .map((x: any) => String(x || "").trim())
    .filter(Boolean);

  if (!orderIds.length) {
    throw new Error(`AliExpress no devolvió ID de pedido: ${JSON.stringify(r)}`);
  }

  const combinedIds = orderIds.join(", ");
  await prisma.order.update({
    where: { id: storeOrderId },
    data: {
      supplierOrderId: combinedIds,
      supplierSource: "aliexpress",
    },
  });

  return {
    aliOrderIds: orderIds,
    combinedIds,
    formattedAddress: formattedAddr,
  };
}

// ── Búsqueda de productos en catálogo AliExpress (aliexpress.ds.text.search) ──

export interface AeSearchProduct {
  id: string;
  title: string;
  image: string;
  price: number;
  originalPrice: number;
  currency: string;
  orders: string;
  score: string;
  evaluateRate: string;
  url: string;
}

export async function searchProducts(
  cfg: AeConfig,
  opts: { query: string; page?: number; pageSize?: number; sort?: string; shipToCountry?: string; currency?: string }
): Promise<{ items: AeSearchProduct[]; totalCount: number; page: number; pageSize: number }> {
  const page = Math.max(1, opts.page || 1);
  const pageSize = Math.min(40, Math.max(1, opts.pageSize || 20));
  const currency = (opts.currency || "EUR").toUpperCase();

  const params: Record<string, string> = {
    keyWord: opts.query.trim(),
    local: "es_ES",
    countryCode: opts.shipToCountry || "ES",
    currency,
    pageSize: String(pageSize),
    pageIndex: String(page),
  };
  if (opts.sort) params.sortBy = opts.sort;

  let res: any = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await callApi<any>(cfg, "aliexpress.ds.text.search", params);
    if (res?.code !== "NGSELECTION_SEARCH_ERROR" && (res?.data || res?.result)) break;
    await new Promise((r) => setTimeout(r, 650 * (attempt + 1)));
  }
  const data = res?.data || res?.result || res;
  const rawList = data?.products?.selection_search_product || data?.products || [];
  const list: any[] = Array.isArray(rawList) ? rawList : [rawList];

  const items: AeSearchProduct[] = list
    .filter((p) => p && p.itemId)
    .map((p) => {
      const id = String(p.itemId);
      const sale = Number(p.targetSalePrice || p.salePrice || 0);
      const orig = Number(p.targetOriginalPrice || p.originalPrice || sale);
      let img = String(p.itemMainPic || "").trim();
      if (img.startsWith("//")) img = "https:" + img;
      return {
        id,
        title: String(p.title || "").trim(),
        image: img,
        price: Math.round(sale * 100) / 100,
        originalPrice: Math.round(orig * 100) / 100,
        currency,
        orders: String(p.orders || "0"),
        score: String(p.score || ""),
        evaluateRate: String(p.evaluateRate || ""),
        url: `https://es.aliexpress.com/item/${id}.html`,
      };
    });

  return {
    items,
    totalCount: Number(data?.totalCount || items.length),
    page,
    pageSize,
  };
}
