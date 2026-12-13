# Changelog — Easy Shop

Todas las versiones y mejoras del core **Easy Shop** se documentan aquí.

## [v1.0.0] - 2026-12-13
### Añadido
- Core e-commerce completo en **Next.js 14 + Prisma + PostgreSQL 18**.
- Backoffice modular (`/panel-admin`): gestión de productos, variantes, stock, categorías jerárquicas, precios en bulk, descuentos, pedidos, clientes, facturas y CRM (IMAP + SMTP).
- **Apariencia y Tienda (`/admin/store`)**: modelo `StoreSetting` en PostgreSQL para personalizar nombre, eslogan, logotipo, colores corporativos y barra de aviso desde la interfaz.
- **Actualizador 1-clic (`/admin/updates`)**: comprobación automática de nuevas versiones contra `konstantinWDK/easy-shop` en GitHub y botón de actualización para modo directo (Coolify Webhook), modo fork (GitHub Actions `sync-upstream.yml`) y modo flota (`COOLIFY_APP_UUIDS`).
- **Auto-migración de BD al arrancar (`docker-entrypoint.sh`)**: ejecuta `prisma db push --skip-generate` automáticamente en cada arranque/actualización del contenedor.
- Pagos con **PayPal Orders v2** validados en servidor (rate limit, CSRF, cálculo de totales en servidor, verificación previa a captura e idempotencia).
- Seguridad: `scrypt` para contraseñas, sesiones HMAC-SHA256, tokens CSRF por sesión y prevención de compras cuando `stock <= 0`.
- Documentación de instalación en [`docs/INSTALLATION.md`](docs/INSTALLATION.md) y `docker-compose.yml` listo para producción.
