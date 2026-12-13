import { NextRequest, NextResponse } from "next/server";
import seoMapData from "./lib/seo-redirects-map.json";
import { ADMIN_BASE_PATH } from "./lib/urls";

const seoMap = seoMapData as {
  productsById: Record<string, string>;
  categoriesById: Record<string, string>;
  imagesById: Record<string, string>;
  exactPaths: Record<string, string>;
};

const CMS_BY_ID: Record<string, string> = {
  "1": "/info/envios",
  "2": "/info/aviso-legal",
  "3": "/info/aviso-legal",
  "4": "/info/tienda",
  "5": "/info/pago-seguro",
  "6": "/info/lopd-y-cookies",
};

const CUSTOMER_ACCOUNT_LEGACY = new Set([
  "/iniciar-sesion",
  "/historial-compra",
  "/direcciones",
  "/datos-personales",
  "/facturas-abono",
  "/seguimiento-pedido",
  "/seguimiento-pedido-invitado",
]);

const LEGACY_ROOT_PAGES = new Set([
  "/mas-vendidos",
  "/novedades",
  "/productos-rebajados",
  "/brands",
  "/proveedor",
  "/confirmacion-pedido",
  "/tiendas",
  "/descuento",
]);

const LEGACY_PRESTA_ADMIN_PATH = "/oodctcpwblbeubag";

const ADMIN_COOKIES = ["jm_admin_session", "__Secure-jm_session", "__Host-jm_session"];

function b64urlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Verifica la sesión de administrador en el middleware (Web Crypto, runtime edge).
 * Es obligatorio aquí: el layout del admin no impide que Next.js genere y envíe los datos de la página.
 */
async function hasAdminSession(req: NextRequest): Promise<boolean> {
  const secret = process.env.JWT_SECRET_KEY;
  if (!secret || secret.length < 32) return false;
  for (const name of ADMIN_COOKIES) {
    const token = req.cookies.get(name)?.value;
    if (!token) continue;
    try {
      const [h, b, sig] = token.split(".");
      if (!h || !b || !sig) continue;
      const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
      if (header?.alg !== "HS256") continue;
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      );
      const ok = await crypto.subtle.verify("HMAC", key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${b}`));
      if (!ok) continue;
      const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(b)));
      if (!payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) continue;
      if (payload.role === "ADMIN" || payload.role === "STAFF") return true;
    } catch {
      // token corrupto: se ignora
    }
  }
  return false;
}

const BAD_BOT_PATTERNS = [
  /AhrefsBot/i, /SemrushBot/i, /DotBot/i, /MJ12bot/i,
  /BLEXBot/i, /DataForSeoBot/i, /serpstatbot/i, /Bytespider/i,
  /PetalBot/i, /GPTBot/i, /CCBot/i, /ClaudeBot/i,
  /anthropic-ai/i, /FacebookBot/i, /Amazonbot/i,
  /MegaIndex/i, /Yandex/i, /barkrowler/i, /Sogou/i,
  /Go-http-client/i, /python-requests/i,
  /Scrapy/i, /ZoominfoBot/i, /SEOkicks/i,
];

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // Block known bad bots/scrapers
  const ua = req.headers.get("user-agent") || "";
  if (BAD_BOT_PATTERNS.some((p) => p.test(ua))) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/legacy-media/")
  ) {
    return NextResponse.next();
  }

  // 0. Seguridad Backoffice: Bloquear acceso directo a /admin público y reescribir la ruta secreta
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return NextResponse.rewrite(new URL("/_not-found", req.url));
  }

  if (
    pathname === ADMIN_BASE_PATH ||
    pathname.startsWith(`${ADMIN_BASE_PATH}/`)
  ) {
    const suffix = pathname.slice(ADMIN_BASE_PATH.length) || "";
    const targetUrl = req.nextUrl.clone();
    // Sin sesión válida → página vacía de acceso (nunca se generan los datos de la ruta pedida).
    targetUrl.pathname = (await hasAdminSession(req)) ? `/admin${suffix}` : "/admin/login";
    if (targetUrl.pathname === "/admin/login") targetUrl.search = "";
    const res = NextResponse.rewrite(targetUrl);
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  if (
    pathname === LEGACY_PRESTA_ADMIN_PATH ||
    pathname.startsWith(`${LEGACY_PRESTA_ADMIN_PATH}/`)
  ) {
    const suffix = pathname.slice(LEGACY_PRESTA_ADMIN_PATH.length) || "";
    return NextResponse.redirect(new URL(`${ADMIN_BASE_PATH}${suffix}`, req.url), 302);
  }

  // 1. Sitemaps antiguos de PrestaShop -> /sitemap.xml (301)
  if (pathname === "/1_es_0_sitemap.xml" || pathname === "/1_index_sitemap.xml") {
    return NextResponse.redirect(new URL("/sitemap.xml", req.url), 301);
  }

  // 2. Coincidencia exacta en el mapa de redirecciones -> Redirección 301 a la nueva URL limpia
  const exactTarget = seoMap.exactPaths[pathname];
  if (exactTarget && exactTarget !== pathname) {
    return NextResponse.redirect(new URL(exactTarget, req.url), 301);
  }

  // 3. Cualquier URL antigua de producto de PrestaShop: /{categoria}/{id_product}-{slug}.html -> 301 a /producto/{slug-limpio}
  const prodMatch =
    pathname.match(/^\/[^/]+\/(\d+)(?:-\d+)?-[^/]+\.html$/i) ||
    pathname.match(/^\/(\d+)(?:-\d+)?-[^/]+\.html$/i);
  if (prodMatch) {
    const productId = prodMatch[1];
    const cleanProductSlug = seoMap.productsById[productId];
    if (cleanProductSlug) {
      return NextResponse.redirect(new URL(`/producto/${cleanProductSlug}`, req.url), 301);
    }
  }

  // 4. Cualquier URL antigua de categoría de PrestaShop: /{id_category}-{slug} -> 301 a /categoria/{slug-limpio}
  const catMatch = pathname.match(/^\/(\d+)-[a-zA-Z0-9_-]+\/?$/);
  if (catMatch) {
    const categoryId = catMatch[1];
    const cleanCategorySlug = seoMap.categoriesById[categoryId];
    if (cleanCategorySlug) {
      return NextResponse.redirect(new URL(`/categoria/${cleanCategorySlug}`, req.url), 301);
    }
  }

  // 5. Imágenes antiguas indexadas en Google Images: /{id_image}-large_default/{slug}.jpg -> 301 a la imagen migrada
  const imgMatch = pathname.match(/^\/(\d+)-[a-zA-Z0-9_-]+\/[^/]+\.(jpg|jpeg|webp|png)$/i);
  if (imgMatch) {
    const imageId = imgMatch[1];
    const newImageUrl = seoMap.imagesById[imageId];
    if (newImageUrl) {
      return NextResponse.redirect(new URL(newImageUrl, req.url), 301);
    }
  }

  // 6. Páginas legales CMS antiguas de PrestaShop: /content/{id}-{slug} -> 301 a /info/{slug}
  const cmsMatch = pathname.match(/^\/content\/(\d+)-[a-zA-Z0-9_-]+\/?$/i);
  if (cmsMatch) {
    const cmsTarget = CMS_BY_ID[cmsMatch[1]];
    if (cmsTarget) {
      return NextResponse.redirect(new URL(cmsTarget, req.url), 301);
    }
  }

  // 7. Contacto, Carrito y Cuenta de Cliente antiguos de PrestaShop -> 301 a sus nuevas rutas limpias
  if (pathname === "/contactenos" || pathname === "/contact-us") {
    return NextResponse.redirect(new URL("/info/contacto", req.url), 301);
  }
  if (pathname === "/carrito" || pathname === "/pedido") {
    return NextResponse.redirect(new URL("/checkout", req.url), 301);
  }
  if (CUSTOMER_ACCOUNT_LEGACY.has(pathname)) {
    return NextResponse.redirect(new URL("/mi-cuenta", req.url), 301);
  }

  // 8. Controlador antiguo index.php?id_product=XX&controller=product -> 301 a la URL limpia
  if (pathname === "/index.php") {
    const ctrl = searchParams.get("controller");
    const idProd = searchParams.get("id_product");
    const idCat = searchParams.get("id_category");
    const idCms = searchParams.get("id_cms");
    if (ctrl === "product" && idProd && seoMap.productsById[idProd]) {
      return NextResponse.redirect(
        new URL(`/producto/${seoMap.productsById[idProd]}`, req.url),
        301
      );
    }
    if (ctrl === "category" && idCat && seoMap.categoriesById[idCat]) {
      return NextResponse.redirect(
        new URL(`/categoria/${seoMap.categoriesById[idCat]}`, req.url),
        301
      );
    }
    if (ctrl === "cms" && idCms && CMS_BY_ID[idCms]) {
      return NextResponse.redirect(new URL(CMS_BY_ID[idCms], req.url), 301);
    }
  }

  // 9. Buscador antiguo /busqueda?s=...
  if (pathname === "/busqueda") {
    const query = searchParams.get("s") || searchParams.get("search_query") || "";
    const targetUrl = query ? `/?q=${encodeURIComponent(query)}` : "/";
    return NextResponse.redirect(new URL(targetUrl, req.url), 301);
  }

  // 10. Otras páginas estáticas antiguas de PrestaShop
  if (LEGACY_ROOT_PAGES.has(pathname)) {
    return NextResponse.redirect(new URL("/", req.url), 301);
  }

  return NextResponse.next();
}
