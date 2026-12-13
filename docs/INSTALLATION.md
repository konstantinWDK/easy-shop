# Guía de Instalación de Easy Shop (`v1.0.0`)

Esta guía explica cómo instalar **Easy Shop** desde cero en tu propio servidor usando **Docker Compose** o **Coolify**, incluyendo la base de datos PostgreSQL, el primer acceso al backoffice, los pagos y las actualizaciones en 1 clic.

---

## 1. Requisitos previos
- **Docker** y **Docker Compose** (o un servidor con **Coolify**).
- **PostgreSQL 15+** *(incluido automáticamente en `docker-compose.yml` con `postgres:18-alpine`)*.
- **Node.js 20+** *(solo si lo ejecutas sin Docker)*.

---

## 2. Base de datos automática
**Easy Shop monta y actualiza las tablas de PostgreSQL automáticamente al arrancar** gracias a `docker-entrypoint.sh`:
1. Al iniciar el contenedor, ejecuta `prisma db push --skip-generate` contra `DATABASE_URL`.
2. Si la base de datos está vacía, crea todas las tablas (productos, variantes, categorías, clientes, pedidos, facturas, CRM, descuentos, `StoreSetting`, etc.).
3. Cuando actualices `easy-shop` a una versión nueva con tablas o columnas nuevas, el esquema se sincroniza solo en el arranque sin perder datos.

---

## 3. Instalación rápida con Docker Compose

### Paso 1: Clonar el repositorio
```bash
git clone https://github.com/konstantinWDK/easy-shop.git
cd easy-shop
```

### Paso 2: Configurar variables de entorno (asistente interactivo)
Puedes usar el asistente CLI para generar `.env`, las claves secretas aleatorias y la ruta secreta del admin automáticamente:
```bash
npm run setup
```
O hacerlo manualmente copiando `.env.example`:
```bash
cp .env.example .env
```
Genera claves aleatorias seguras y rellena `.env`:
```bash
# Generar claves de ejemplo
openssl rand -hex 32   # para JWT_SECRET_KEY
openssl rand -hex 32   # para CSRF_SECRET_KEY
openssl rand -hex 16   # para SECRETS_ENCRYPTION_KEY
```
Variables principales en `.env`:
- `POSTGRES_PASSWORD`: contraseña para PostgreSQL (si usas `docker-compose.yml`).
- `JWT_SECRET_KEY`, `CSRF_SECRET_KEY`, `SECRETS_ENCRYPTION_KEY`: obligatorias en producción.
- `ADMIN_INITIAL_PASSWORD`: contraseña inicial para crear tu primer administrador.
- `NEXT_PUBLIC_SITE_URL`: URL pública de tu tienda (ej. `https://tutienda.com`).
- `NEXT_PUBLIC_ADMIN_PATH`: ruta secreta del backoffice (por defecto `/panel-admin`).

### Paso 3: Levantar la tienda y la base de datos
```bash
docker compose up -d --build
```
En pocos segundos la tienda estará escuchando en `http://localhost:3000` (y el panel admin en `http://localhost:3000/panel-admin`).

---

## 4. Instalación en Coolify
1. Crea una base de datos **PostgreSQL** en tu proyecto de Coolify y copia su `DATABASE_URL`.
2. Crea una **Application** apuntando a `https://github.com/konstantinWDK/easy-shop` (rama `main`, Build Pack: `Dockerfile`).
3. Añade las variables de entorno (`DATABASE_URL`, `JWT_SECRET_KEY`, `CSRF_SECRET_KEY`, `SECRETS_ENCRYPTION_KEY`, `ADMIN_INITIAL_PASSWORD`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ADMIN_PATH`).
4. Pulsa **Deploy**. Al arrancar el contenedor, Easy Shop creará todas las tablas en PostgreSQL automáticamente.

---

## 5. Asistente web de primera instalación (`/setup`) y primeros pasos
1. Al entrar por primera vez a tu tienda (`/setup` o al intentar abrir el panel admin `NEXT_PUBLIC_ADMIN_PATH`), **Easy Shop** detecta que aún no hay ningún administrador en PostgreSQL y abre el **Asistente de Instalación**.
2. Configura el nombre de la tienda, colores, email de contacto y crea tu usuario **Administrador** (contraseña hasheada con `scrypt`).
3. Al finalizar, el asistente te muestra el enlace exacto de tu panel admin (`https://tutienda.com/panel-admin` o el `NEXT_PUBLIC_ADMIN_PATH` que hayas elegido) y **se bloquea permanentemente** por seguridad.
4. Dentro del panel, ve a **Ajustes → Apariencia y Tienda** (`/admin/store`) para personalizar logotipo/textos y a **Ajustes → Correo** (`/admin/crm/smtp`) para SMTP/IMAP.
5. Añade tus credenciales de **PayPal** en las variables de entorno (`PAYPAL_MODE`, `PAYPAL_LIVE_CLIENT_ID`, `PAYPAL_LIVE_CLIENT_SECRET`, `PAYPAL_LIVE_WEBHOOK_ID`).

---

## 6. Actualizaciones en 1 clic (`/admin/updates`)
- **Tienda directa desde `easy-shop`**: añade `COOLIFY_DEPLOY_WEBHOOK` en tus variables de entorno. En `/admin/updates` verás si hay nueva versión en GitHub y podrás actualizar con el botón **Actualizar esta tienda ahora**.
- **Tienda con diseño propio (fork)**: añade `.github/workflows/sync-upstream.yml` en tu repo y configura `GITHUB_SYNC_REPO` + `GITHUB_SYNC_TOKEN` para sincronizar el core manteniendo intacta tu portada.
