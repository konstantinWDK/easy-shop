# Pagos (PayPal ahora, Stripe preparado)

## Cómo funciona un cobro con PayPal

1. **Carrito → "Continuar al pago"**: se validan los datos de envío y aparecen los botones oficiales de PayPal (PayPal y tarjeta).
2. **`POST /api/paypal/create-order`**: el servidor calcula el importe (precios, cupón, stock) y lo guarda en una
   `CheckoutSession`. Crea la orden en PayPal con ese importe y `custom_id` = id de la sesión.
3. El cliente **aprueba** el pago en la ventana de PayPal.
4. **`POST /api/paypal/capture-order`**:
   - solo acepta órdenes creadas por la tienda (tiene que existir su sesión);
   - recalcula con lo guardado en la sesión (ignora lo que mande el navegador);
   - consulta la orden en PayPal y comprueba importe, moneda, `custom_id` y que esté aprobada **antes de cobrar**;
   - captura con `PayPal-Request-Id` (un reintento no cobra dos veces);
   - crea el pedido: estado *Pago aceptado* (o *Esperando el pago* si PayPal lo deja pendiente), factura, cupón, stock y email.
5. **Webhook `/api/paypal/webhook`**: confirma pagos pendientes, registra reembolsos y denegaciones hechos desde PayPal
   y avisa de contracargos. La firma se verifica con la API de PayPal.

Si el cobro se hace pero falla el registro del pedido, queda en el log como `COBRADO SIN PEDIDO` y en
`CheckoutSession.error` con el ID de captura, para revisarlo y reembolsar.

## Modo pruebas (sandbox) y modo real (live)

En `juguetesmax-v2/.env`:

```
PAYPAL_MODE=live          # o sandbox
PAYPAL_LIVE_CLIENT_ID=...    PAYPAL_LIVE_CLIENT_SECRET=...    PAYPAL_LIVE_WEBHOOK_ID=...
PAYPAL_SANDBOX_CLIENT_ID=... PAYPAL_SANDBOX_CLIENT_SECRET=... PAYPAL_SANDBOX_WEBHOOK_ID=...
```

Cambiar de modo: editar `PAYPAL_MODE` y reiniciar el contenedor (`docker restart juguetesmax-v2-web`).

En sandbox:
- la tienda muestra un aviso **"MODO PRUEBAS"** junto a los botones de pago y el admin muestra **"PayPal SANDBOX"**;
- los pedidos se marcan como **PRUEBA** (`Order.testMode`), no cuentan en la facturación (`valid = false`)
  y **no gastan número de factura**;
- el email de confirmación lleva **[PRUEBA]** en el asunto;
- el stock sí se descuenta en la v2 (lo corrige `npm run sync:catalog` mientras PrestaShop sea la tienda principal).

Cada pago recuerda en qué modo se hizo (`OrderPayment.testMode`): un reembolso de un pago sandbox va siempre a sandbox
aunque la tienda esté en live, y al revés.

### Crear las credenciales sandbox
1. developer.paypal.com → **Apps & Credentials** → pestaña **Sandbox** → **Create App** (tipo *Merchant*).
2. Copiar *Client ID* y *Secret* a `PAYPAL_SANDBOX_CLIENT_ID` / `PAYPAL_SANDBOX_CLIENT_SECRET`.
3. **Testing Tools → Sandbox Accounts**: usar la cuenta *Personal* (comprador) para pagar en las pruebas.
   Tarjetas de prueba: **Testing Tools → Card Testing** (Card Generator).

### Webhooks (live y sandbox)
En la app (live o sandbox) → **Webhooks → Add Webhook**:
- URL live: `https://juguetesmax.com/api/paypal/webhook`
- URL sandbox: `https://juguetesmax.com/api/paypal/webhook?mode=sandbox`
- Eventos: `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`,
  `PAYMENT.CAPTURE.REVERSED`, `CUSTOMER.DISPUTE.CREATED`.
- Copiar el **Webhook ID** a `PAYPAL_LIVE_WEBHOOK_ID` / `PAYPAL_SANDBOX_WEBHOOK_ID`.

La URL tiene que ser pública con HTTPS: mientras la v2 esté solo en el NAS, los webhooks no llegan
(la tienda funciona igual; solo no se entera de lo que se haga desde el panel de PayPal).

## Reembolsos
Desde la ficha del pedido (admin). Pasan por `lib/payments/index.ts → refundOnline()`, que elige la pasarela del pago
original y su modo. Se pueden devolver:
- pagos PayPal y tarjeta de la v2;
- pagos PayPal y tarjeta de PrestaShop Checkout (misma cuenta PayPal, ID de captura importado);
- pagos Stripe, cuando haya claves (`STRIPE_*`).
Braintree (2019-2020) y transferencias: hacerlo fuera y **registrar como manual**.

## Stripe (pendiente)
Ya preparado en `lib/payments/stripe.ts`: configuración por modo (`STRIPE_MODE`, `STRIPE_TEST_*`, `STRIPE_LIVE_*`),
reembolsos por la API y verificación de la firma del webhook. Para cobrar con Stripe faltaría:
1. `POST /api/stripe/create-intent`: mismo patrón que PayPal (`quoteCheckout` → `CheckoutSession` → PaymentIntent con
   `metadata.session_id`, importe en céntimos, `Idempotency-Key`).
2. Payment Element en el carrito (`@stripe/stripe-js`, clave publicable) y `confirmPayment`.
3. Webhook `payment_intent.succeeded` / `charge.refunded` que cree/actualice el pedido (no fiarse del navegador).
4. Añadir `https://js.stripe.com` y `https://api.stripe.com` a la CSP de `next.config.mjs`.

## Archivos
- `src/lib/payments/paypal.ts` — cliente PayPal (modos, token en caché, órdenes, captura, reembolso, webhook)
- `src/lib/payments/stripe.ts` — Stripe (config, reembolso, firma webhook)
- `src/lib/payments/index.ts` — reembolsos por pasarela, modos activos
- `src/lib/payments/checkout.ts` — importe (carrito + cupón + stock), referencia de pedido, IP del cliente
- `src/app/api/paypal/{config,create-order,capture-order,webhook}/route.ts`
- `src/components/PayPalCheckoutButtons.tsx` — botones del SDK de PayPal
- Tablas: `CheckoutSession`, `PaymentEvent`, `OrderPayment.status/testMode`, `Order.testMode`
