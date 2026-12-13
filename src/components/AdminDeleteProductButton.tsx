"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { adminUrl } from "@/lib/urls";

export function AdminDeleteProductButton({
  csrfToken,
  productId,
  productName,
  redirectAfter = false,
  compact = false,
}: {
  csrfToken: string;
  productId: number;
  productName: string;
  redirectAfter?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    const ok = window.confirm(
      `¿Seguro que quieres borrar el producto "${productName}"? Esta acción no se puede deshacer.`
    );
    if (!ok) return;

    setBusy(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrfToken, id: productId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data?.error || "No se pudo borrar el producto.");
        return;
      }
      if (redirectAfter) {
        router.push(adminUrl("/products"));
      }
      router.refresh();
    } catch {
      window.alert("Error de red al borrar el producto.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={busy}
      title="Borrar producto"
      className={
        compact
          ? "inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
          : "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-bold transition disabled:opacity-50"
      }
    >
      <Trash2 className="w-3.5 h-3.5" />
      <span>{busy ? "Borrando..." : "Borrar"}</span>
    </button>
  );
}
