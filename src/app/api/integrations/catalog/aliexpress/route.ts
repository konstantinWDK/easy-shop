import { NextRequest } from "next/server";
import { apiJson, requireCatalogApi } from "@/lib/catalog-integration";
import { getAeConfig, getProductDetail, searchProducts } from "@/lib/aliexpress";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await requireCatalogApi(req, "supplier-aliexpress", 60, "write");
  if (denied) return denied;

  const cfg = await getAeConfig();
  if (!cfg || !cfg.accessToken) {
    return apiJson({ error: "AliExpress no configurado o sin token activo en la tienda" }, 503);
  }

  // Modo 1: Búsqueda por palabras clave (?q=...)
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q) {
    const page = Number(req.nextUrl.searchParams.get("page") || 1) || 1;
    const pageSize = Number(req.nextUrl.searchParams.get("pageSize") || 20) || 20;
    const sort = (req.nextUrl.searchParams.get("sort") || "").trim() || undefined;
    try {
      const data = await searchProducts(cfg, { query: q, page, pageSize, sort });
      return apiJson({ ok: true, ...data }, 200);
    } catch (e: any) {
      return apiJson({ ok: false, error: e?.message || "Error buscando en AliExpress API" }, 500);
    }
  }

  // Modo 2: Detalle de un producto por ID o URL (?id=... o ?url=...)
  const raw = req.nextUrl.searchParams.get("id") || req.nextUrl.searchParams.get("url") || "";
  const match = raw.match(/(\d{8,20})/);
  const productId = match ? match[1] : raw.trim();

  if (!productId) {
    return apiJson({ error: "Falta q (búsqueda) o id/url de producto de AliExpress" }, 400);
  }

  try {
    const product = await getProductDetail(cfg, productId);
    return apiJson({ ok: true, product }, 200);
  } catch (e: any) {
    return apiJson({ ok: false, error: e?.message || "Error al consultar AliExpress API" }, 500);
  }
}
