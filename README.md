# Easy Shop 🛒

Core e-commerce de código abierto construido con **Next.js 14 (App Router)**, **Prisma**, **PostgreSQL** y **Tailwind CSS**.  
Pensado para levantar nuevas tiendas en minutos y gestionar múltiples tiendas desde un único repositorio centralizado.

## ✨ Características incluidas
- **Backoffice completo (`/panel-admin` o `NEXT_PUBLIC_ADMIN_PATH`)**:
  - Productos, variantes, stock (con bloqueo real de compra sin stock), categorías jerárquicas y precios en bulk.
  - Pedidos, clientes, facturas PDF/HTML, estados de pedido y plantillas de email.
  - Descuentos de catálogo y cupones de carrito.
  - **CRM / Soporte**: bandeja IMAP + respuestas SMTP integradas.
  - **Apariencia y Tienda (`/admin/store`)**: edita nombre, eslogan, logo, colores corporativos, barra de aviso y descripción sin tocar código.
  - **Actualizaciones Centralizadas (`/admin/updates`)**: botón **"Actualizar todas las tiendas"** conectado a la API de Coolify para desplegar nuevas versiones del core en todas tus tiendas con un clic.
- **Pagos seguros**: PayPal Orders v2 con cálculo de totales en servidor, verificación previa a captura, CSRF, rate limit e idempotencia por webhook (y base preparada para Stripe).
- **Seguridad**: contraseñas con `scrypt`, sesiones firmadas HMAC-SHA256, tokens CSRF por sesión, cabeceras CSP/HSTS/nosniff.

## 🚀 Instalación rápida con Docker Compose

> 📖 Consulta la guía completa paso a paso en [**`docs/INSTALLATION.md`**](docs/INSTALLATION.md) y el historial de versiones en [**`CHANGELOG.md`**](CHANGELOG.md).

**Base de datos automática**: al arrancar el contenedor (`docker-entrypoint.sh`), Easy Shop ejecuta automáticamente `prisma db push` para crear y actualizar todas las tablas en PostgreSQL.

1. Clona el repositorio y configura `.env`:
   ```bash
   cp .env.example .env
   # Edita DATABASE_URL, JWT_SECRET_KEY, CSRF_SECRET_KEY, SECRETS_ENCRYPTION_KEY y ADMIN_INITIAL_PASSWORD
   ```
2. Levanta PostgreSQL y la aplicación:
   ```bash
   docker compose up -d --build
   docker compose exec app npx prisma db push
   ```
3. Entra en `http://localhost:3000` (y al backoffice en `http://localhost:3000/panel-admin`).

## 🔄 Despliegue Multi-Tienda en Coolify
1. Crea tantas aplicaciones en Coolify como tiendas quieras, todas apuntando al mismo repositorio **`easy-shop`**.
2. Configura en cada tienda su propia `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`, `PAYPAL_*` y `SMTP_*`.
3. En tu instancia principal, define `COOLIFY_URL`, `COOLIFY_API_TOKEN` y `COOLIFY_APP_UUIDS` para activar el botón de actualización masiva en **Ajustes → Actualizaciones**.
