import type { MetadataRoute } from "next";
import { ADMIN_BASE_PATH } from "@/lib/urls";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://example.com";
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        ADMIN_BASE_PATH,
        `${ADMIN_BASE_PATH}/`,
        "/api/",
        "/mi-cuenta",
        "/checkout",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

