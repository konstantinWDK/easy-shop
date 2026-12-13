import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { CartProvider } from "@/components/CartContext";
import { RouteTransitionLoader } from "@/components/RouteTransitionLoader";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://example.com"),
  title: {
    default: "Easy Shop | Tienda Online de Gorras, Viseras y Complementos",
    template: "%s | Easy Shop",
  },
  description: "Tienda online especializada en gorras: gorras planas, trucker, béisbol, vintage y modelos exclusivos. Envío gratis con seguimiento.",
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Easy Shop",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=swap"
        />
      </head>
      <body className="min-h-screen antialiased flex flex-col">
        <CartProvider>
          <RouteTransitionLoader />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}

