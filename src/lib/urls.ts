export const ADMIN_BASE_PATH =
  process.env.NEXT_PUBLIC_ADMIN_PATH || "/panel-admin";

export function adminUrl(subpath = ""): string {
  if (!subpath || subpath === "/") return ADMIN_BASE_PATH;
  const clean = subpath.startsWith("/") ? subpath : `/${subpath}`;
  return `${ADMIN_BASE_PATH}${clean}`;
}

export function getProductUrl(product: { slug: string }): string {
  return `/producto/${encodeURIComponent(product.slug)}`;
}

export function getCategoryUrl(category: { slug: string }): string {
  return `/categoria/${encodeURIComponent(category.slug)}`;
}
