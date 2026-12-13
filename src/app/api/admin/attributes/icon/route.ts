import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/payments/checkout";
import { ensurePokemonIcon, isIconUrl, resolveStaticPokemonIcon } from "@/lib/pokemon-icons";

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg"]);
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

export async function POST(req: NextRequest) {
  if (!checkRateLimit(`admin-attr-icon:${clientIp(req.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Demasiadas solicitudes." }, { status: 429 });
  }
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Formulario inválido." }, { status: 400 });
    const csrfToken = String(form.get("csrfToken") || "");
    if (!validateAdminCsrf(csrfToken)) {
      return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
    }
    const valueId = Number(form.get("valueId"));
    const file = form.get("file");
    if (!Number.isInteger(valueId) || valueId <= 0) {
      return NextResponse.json({ error: "Atributo inválido." }, { status: 400 });
    }
    if (!(file instanceof File) || file.size <= 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Imagen inválida (máximo 2 MB)." }, { status: 400 });
    }
    const ext = path.extname(file.name || "").toLowerCase() || ".png";
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json({ error: "Formato no permitido." }, { status: 400 });
    }

    const attrVal = await prisma.attributeValue.findUnique({ where: { id: valueId }, select: { id: true } });
    if (!attrVal) return NextResponse.json({ error: "Atributo no encontrado." }, { status: 404 });

    const dir = path.resolve(process.cwd(), "uploads", "pokemon-icons");
    await fs.mkdir(dir, { recursive: true });
    const fileName = `attr-${valueId}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(dir, fileName), buf);
    const iconUrl = `/api/uploads/pokemon-icons/${fileName}`;

    await prisma.attributeValue.update({ where: { id: valueId }, data: { color: iconUrl } });
    return NextResponse.json({ ok: true, iconUrl });
  }

  const raw = await req.json().catch(() => null);
  if (!raw || !validateAdminCsrf(raw.csrfToken)) {
    return NextResponse.json({ error: "Token CSRF inválido." }, { status: 403 });
  }
  const valueId = Number(raw.valueId);
  if (!Number.isInteger(valueId) || valueId <= 0) {
    return NextResponse.json({ error: "Atributo inválido." }, { status: 400 });
  }
  const attrVal = await prisma.attributeValue.findUnique({
    where: { id: valueId },
    include: { group: { select: { name: true } } },
  });
  if (!attrVal) return NextResponse.json({ error: "Atributo no encontrado." }, { status: 404 });

  if (raw.action === "reset") {
    if (isIconUrl(attrVal.color)) {
      await prisma.attributeValue.update({ where: { id: valueId }, data: { color: null } });
    }
    const fallback = resolveStaticPokemonIcon(attrVal.name);
    return NextResponse.json({ ok: true, iconUrl: fallback });
  }

  if (raw.action === "auto_pokeapi") {
    const iconUrl = await ensurePokemonIcon(prisma, attrVal.id, attrVal.name, attrVal.group.name);
    return NextResponse.json({ ok: true, iconUrl });
  }

  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}
