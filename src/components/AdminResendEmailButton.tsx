"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";

export function AdminResendEmailButton({
  emailLogId,
  csrfToken,
}: {
  emailLogId: number;
  csrfToken: string;
}) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleResend = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/admin/emails/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailLogId, csrfToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Error al reenviar");
      } else {
        setSent(true);
        router.refresh();
      }
    } catch {
      setError("Error de conexión");
    } finally {
      setSending(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleResend}
        disabled={sending || sent}
        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-[11px] font-bold px-2.5 py-1 shadow-sm transition disabled:opacity-60"
      >
        <RotateCw className={`w-3 h-3 ${sending ? "animate-spin" : ""}`} />
        <span>{sent ? "Enviado" : sending ? "Reenviando..." : "Reenviar"}</span>
      </button>
      {error && <span className="text-[11px] font-semibold text-red-600">{error}</span>}
    </span>
  );
}
