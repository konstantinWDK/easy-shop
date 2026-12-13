import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getOrCreateCsrfToken } from "@/lib/auth-server";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreFooter } from "@/components/StoreFooter";
import { PasswordResetForm } from "@/components/PasswordResetForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nueva contraseña | Easy Shop",
};

export default async function NewPasswordPage() {
  const csrfToken = getOrCreateCsrfToken();
  const categories = await prisma.category.findMany({
    where: { parentId: null, active: true },
    orderBy: { position: "asc" },
    select: { id: true, name: true, slug: true },
  });

  return (
    <>
      <StoreHeader categories={categories} csrfToken={csrfToken} />
      <main className="max-w-md mx-auto px-4 py-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Nueva contraseña</h1>
        <p className="text-sm text-gray-600 mb-6">
          Introduce tu nueva contraseña.
        </p>
        <PasswordResetForm csrfToken={csrfToken} />
      </main>
      <StoreFooter />
    </>
  );
}
