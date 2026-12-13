import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { CheckoutPageClient } from "@/components/CheckoutPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Finalizar Compra | Easy Shop",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const csrfToken = getOrCreateCsrfToken();
  let categories: Array<{ id: number; name: string; slug: string }> = [];
  try {
    categories = await prisma.category.findMany({
      where: { active: true, levelDepth: { gte: 2 } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      take: 18,
      select: { id: true, name: true, slug: true },
    });
  } catch {
    categories = [];
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <StoreHeader categories={categories} csrfToken={csrfToken} />
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-8">
        <CheckoutPageClient csrfToken={csrfToken} />
      </main>
      <StoreFooter />
    </div>
  );
}

