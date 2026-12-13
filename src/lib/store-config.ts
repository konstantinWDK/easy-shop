import { prisma } from "./prisma";

export interface HomeBannerItem {
  title: string;
  image: string;
  href: string;
}

export interface HomeConfig {
  heroTitle?: string;
  heroBanners?: HomeBannerItem[];
  featuredCategorySlugs?: string[];
}

export interface StoreConfig {
  storeName: string;
  tagline: string;
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
  theme: string;
  announcementText: string;
  contactEmail: string;
  footerDescription: string;
  homeConfig: HomeConfig;
}

export function defaultStoreConfig(): StoreConfig {
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "Easy Shop";
  return {
    storeName,
    tagline: "Tienda online",
    logoUrl: process.env.NEXT_PUBLIC_LOGO_URL || null,
    primaryColor: process.env.NEXT_PUBLIC_PRIMARY_COLOR || "#111827",
    accentColor: process.env.NEXT_PUBLIC_ACCENT_COLOR || "#f59e0b",
    theme: process.env.NEXT_PUBLIC_STORE_THEME || "default",
    announcementText: "Envío gratis con seguimiento en todos tus pedidos",
    contactEmail: process.env.CONTACT_EMAIL || "info@example.com",
    footerDescription: `${storeName} — Tienda online gestionada con Easy Shop.`,
    homeConfig: {},
  };
}

/**
 * Carga la configuración de la tienda desde PostgreSQL (`StoreSetting`),
 * con fallback seguro a variables de entorno si aún no existe registro.
 */
export async function loadStoreConfig(): Promise<StoreConfig> {
  const fallback = defaultStoreConfig();
  try {
    const row = await prisma.storeSetting.findUnique({ where: { id: 1 } });
    if (!row) return fallback;
    return {
      storeName: row.storeName || fallback.storeName,
      tagline: row.tagline || fallback.tagline,
      logoUrl: row.logoUrl || fallback.logoUrl,
      primaryColor: row.primaryColor || fallback.primaryColor,
      accentColor: row.accentColor || fallback.accentColor,
      theme: row.theme || fallback.theme,
      announcementText: row.announcementText || fallback.announcementText,
      contactEmail: row.contactEmail || fallback.contactEmail,
      footerDescription: row.footerDescription || fallback.footerDescription,
      homeConfig: (row.homeConfig as HomeConfig) || {},
    };
  } catch {
    return fallback;
  }
}
