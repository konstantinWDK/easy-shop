"use client";

import React, { useEffect, useRef, useState } from "react";
import { CreditCard, FlaskConical, Wallet } from "lucide-react";

/**
 * Botones oficiales de PayPal (Tarjeta de crédito/débito por defecto y PayPal).
 * El cliente aprueba el pago en la ventana de PayPal y solo entonces se captura en el servidor.
 */

declare global {
  interface Window {
    paypal?: {
      FUNDING?: {
        PAYPAL: string;
        CARD: string;
      };
      Buttons: (opts: Record<string, unknown>) => {
        render: (el: HTMLElement) => Promise<void>;
        close?: () => void;
        isEligible?: () => boolean;
      };
    };
  }
}

let sdkPromise: Promise<void> | null = null;

function loadSdk(clientId: string): Promise<void> {
  if (window.paypal) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    const params = new URLSearchParams({
      "client-id": clientId,
      currency: "EUR",
      intent: "capture",
      components: "buttons",
      locale: "es_ES",
      "enable-funding": "card",
      "disable-funding":
        "paylater,sepa,bancontact,blik,eps,giropay,ideal,mercadopago,mybank,p24,sofort,venmo",
    });
    s.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error("No se pudo cargar la pasarela de pago."));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export function PayPalCheckoutButtons({
  createOrder,
  onApprove,
  onError,
  disabled,
}: {
  /** Crea la orden en el servidor y devuelve su id. Si lanza, se cancela el pago. */
  createOrder: () => Promise<string>;
  /** Captura en el servidor tras la aprobación del cliente. */
  onApprove: (paypalOrderId: string) => Promise<void>;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handlers = useRef({ createOrder, onApprove, onError });
  handlers.current = { createOrder, onApprove, onError };
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [sandbox, setSandbox] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<"card" | "paypal">("card");

  useEffect(() => {
    let cancelled = false;
    let instance: { close?: () => void } | null = null;
    setStatus("loading");

    (async () => {
      try {
        const cfg = await (await fetch("/api/paypal/config")).json();
        if (!cfg.clientId) throw new Error("El pago no está disponible ahora mismo.");
        if (!cancelled) setSandbox(Boolean(cfg.sandbox));
        await loadSdk(cfg.clientId);
        if (cancelled || !containerRef.current || !window.paypal) return;

        containerRef.current.innerHTML = "";
        const fundingSource =
          selectedMethod === "card"
            ? window.paypal.FUNDING?.CARD
            : window.paypal.FUNDING?.PAYPAL;

        const baseOptions: Record<string, unknown> = {
          style:
            selectedMethod === "card"
              ? { layout: "vertical", shape: "pill", color: "black", label: "pay", height: 46 }
              : { layout: "vertical", shape: "pill", color: "gold", label: "pay", height: 46 },
          createOrder: () => handlers.current.createOrder(),
          onApprove: async (data: { orderID: string }) => {
            await handlers.current.onApprove(data.orderID);
          },
          onCancel: () =>
            handlers.current.onError("Has cancelado el pago. Tu carrito sigue guardado."),
          onError: (err: unknown) => {
            const msg = err instanceof Error ? err.message : "";
            handlers.current.onError(
              msg && !/Expected an order id/i.test(msg)
                ? `Error en el pago: ${msg}`
                : "No se pudo iniciar el pago."
            );
          },
        };

        let buttons = fundingSource
          ? window.paypal.Buttons({ ...baseOptions, fundingSource })
          : window.paypal.Buttons(baseOptions);

        // Si el método individual no es elegible en este navegador/región, usar botones combinados
        if (buttons.isEligible && !buttons.isEligible()) {
          buttons = window.paypal.Buttons(baseOptions);
        }

        instance = buttons;
        await buttons.render(containerRef.current);
        if (!cancelled) setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setStatus("error");
          handlers.current.onError((e as Error).message);
        }
      }
    })();

    return () => {
      cancelled = true;
      instance?.close?.();
    };
  }, [selectedMethod]);

  return (
    <div className={`space-y-3.5 ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {sandbox && (
        <p className="rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 flex items-center justify-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5 shrink-0" />
          <span>
            MODO PRUEBAS (sandbox): no se cobra dinero real. Usa una cuenta de comprador de prueba.
          </span>
        </p>
      )}

      {/* Selector de método de pago: Tarjeta de crédito/débito seleccionada por defecto */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setSelectedMethod("card")}
          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
            selectedMethod === "card"
              ? "border-slate-900 bg-slate-900 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
          }`}
        >
          <CreditCard className="w-5 h-5 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold leading-tight">Tarjeta de Crédito / Débito</p>
            <p
              className={`text-[10px] mt-0.5 ${
                selectedMethod === "card" ? "text-slate-300" : "text-slate-500"
              }`}
            >
              Visa, Mastercard · Sin cuenta PayPal
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedMethod("paypal")}
          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
            selectedMethod === "paypal"
              ? "border-purple-700 bg-purple-700 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-700 hover:border-purple-400"
          }`}
        >
          <Wallet className="w-5 h-5 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold leading-tight">PayPal</p>
            <p
              className={`text-[10px] mt-0.5 ${
                selectedMethod === "paypal" ? "text-purple-100" : "text-slate-500"
              }`}
            >
              Pago rápido con tu cuenta PayPal
            </p>
          </div>
        </button>
      </div>

      {status === "loading" && (
        <p className="text-center text-xs text-slate-500 py-3">
          Cargando pasarela de pago segura…
        </p>
      )}
      <div ref={containerRef} />
    </div>
  );
}
