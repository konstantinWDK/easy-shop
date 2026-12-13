"use client";

import React from "react";

export function PrintInvoiceButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print bg-brand-600 hover:bg-brand-700 text-white font-bold px-4 py-2 rounded-xl text-xs shadow transition"
    >
      🖨️ Imprimir / Guardar Factura en PDF
    </button>
  );
}

