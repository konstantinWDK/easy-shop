import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";

export interface FleetTarget {
  uuid: string;
  name: string;
}

function parseTargets(): FleetTarget[] {
  const raw = process.env.COOLIFY_APP_UUIDS || "";
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [uuid, ...rest] = entry.split(":");
      return {
        uuid: uuid.trim(),
        name: rest.join(":").trim() || uuid.trim(),
      };
    })
    .filter((t) => t.uuid.length >= 6);
}

const DeploySchema = z.object({
  csrfToken: z.string().min(10),
  uuid: z.string().trim().min(6).max(64).optional(),
});

export async function GET() {
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const configured = Boolean(process.env.COOLIFY_URL && process.env.COOLIFY_API_TOKEN);
  return NextResponse.json({
    configured,
    targets: parseTargets(),
  });
}

export async function POST(req: NextRequest) {
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = DeploySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if (!validateAdminCsrf(parsed.data.csrfToken)) {
    return NextResponse.json({ error: "CSRF inválido" }, { status: 403 });
  }

  const baseUrl = (process.env.COOLIFY_URL || "").replace(/\/+$/, "");
  const token = process.env.COOLIFY_API_TOKEN || "";
  if (!baseUrl || !token) {
    return NextResponse.json(
      { error: "Faltan COOLIFY_URL o COOLIFY_API_TOKEN en las variables de entorno." },
      { status: 503 }
    );
  }

  const allTargets = parseTargets();
  const targets = parsed.data.uuid
    ? allTargets.filter((t) => t.uuid === parsed.data.uuid)
    : allTargets;

  if (targets.length === 0) {
    return NextResponse.json({ error: "No hay tiendas configuradas en COOLIFY_APP_UUIDS." }, { status: 400 });
  }

  const results = await Promise.all(
    targets.map(async (t) => {
      try {
        const res = await fetch(`${baseUrl}/api/v1/deploy?uuid=${encodeURIComponent(t.uuid)}&force=true`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const text = await res.text().catch(() => "");
        return {
          uuid: t.uuid,
          name: t.name,
          ok: res.ok,
          status: res.status,
          detail: res.ok ? "Despliegue iniciado" : text.slice(0, 180) || `HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          uuid: t.uuid,
          name: t.name,
          ok: false,
          status: 0,
          detail: err instanceof Error ? err.message : "Error de conexión",
        };
      }
    })
  );

  return NextResponse.json({ ok: true, results });
}
