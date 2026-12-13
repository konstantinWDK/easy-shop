#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[easy-shop] Sincronizando esquema PostgreSQL con Prisma..."
  node node_modules/prisma/build/index.js db push --skip-generate || {
    echo "[easy-shop] Esperando a PostgreSQL (3s) y reintentando..."
    sleep 3
    node node_modules/prisma/build/index.js db push --skip-generate
  }
fi

exec node server.js
