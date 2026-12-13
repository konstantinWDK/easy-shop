import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { ContactForm } from "@/components/ContactForm";
import { LEGAL_PAGES } from "@/lib/legal-pages";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contacto | Easy Shop",
  description: "Formulario de contacto y preguntas frecuentes de Easy Shop",
  alternates: { canonical: "/contacto" },
};

export default async function ContactPage() {
  const csrfToken = getOrCreateCsrfToken();
  const categories = await prisma.category.findMany({
    where: { parentId: null, active: true },
    orderBy: { position: "asc" },
    select: { id: true, name: true, slug: true },
  });

  const faq = LEGAL_PAGES["contacto"];

  return (
    <>
      <StoreHeader categories={categories} csrfToken={csrfToken} />
      <main className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Contacto</h1>

        {/* FAQ */}
        {faq?.sections.map((section, i) => (
          <section key={i} className="mb-8">
            <h2 className="text-lg font-semibold text-gray-800 mb-3">{section.heading}</h2>
            {section.paragraphs.map((p, j) => (
              <p key={j} className="text-gray-600 text-sm mb-2">{p}</p>
            ))}
            {section.bullets && (
              <ul className="list-disc list-inside space-y-2 text-sm text-gray-600 ml-2">
                {section.bullets.map((b, k) => (
                  <li key={k}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {/* Formulario */}
        <section className="border-t pt-8">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">
            Envíanos un mensaje
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Rellena el formulario y te responderemos lo antes posible.
          </p>
          <ContactForm csrfToken={csrfToken} />
        </section>
      </main>
      <StoreFooter />
    </>
  );
}
