import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, validateAdminCsrf } from "@/lib/auth-server";
import { checkCoreUpdate } from "@/lib/core-update";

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
  mode: z.enum(["self", "fleet"]).default("fleet"),
  uuid: z.string().trim().min(6).max(64).optional(),
});

export async function GET() {
  if (!requireAdminSession()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [core, targets] = await Promise.all([
    checkCoreUpdate(),
    Promise.resolve(parseTargets()),
  ]);
  const fleetConfigured = Boolean(process.env.COOLIFY_URL && process.env.COOLIFY_API_TOKEN);
  return NextResponse.json({
    core,
    fleetConfigured,
    targets,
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

  if (parsed.data.mode === "self") {
    const ghRepo = process.env.GITHUB_SYNC_REPO;
    const ghToken = process.env.GITHUB_SYNC_TOKEN;
    const ghWorkflow = process.env.GITHUB_SYNC_WORKFLOW || "sync-upstream.yml";
    if (ghRepo && ghToken) {
      const res = await fetch(
        `https://api.github.com/repos/${ghRepo}/actions/workflows/${encodeURIComponent(ghWorkflow)}/dispatches`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ghToken}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "easy-shop-updater",
          },
          body: JSON.stringify({ ref: process.env.GITHUB_SYNC_BRANCH || "main" }),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        return NextResponse.json(
          { error: `GitHub Actions devolvió HTTP ${res.status}: ${txt.slice(0, 180)}` },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        selfMessage: "Sincronización con Easy Shop y despliegue iniciados en GitHub Actions.",
      });
    }

    const webhook = process.env.COOLIFY_DEPLOY_WEBHOOK;
    if (webhook) {
      const res = await fetch(webhook, { method: "POST" });
      if (!res.ok) {
        return NextResponse.json(
          { error: `El webhook de Coolify devolvió HTTP ${res.status}` },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        selfMessage: "Actualización y redespliegue de la tienda iniciados en Coolify.",
      });
    }

    return NextResponse.json(
      { error: "Configura GITHUB_SYNC_REPO + GITHUB_SYNC_TOKEN o COOLIFY_DEPLOY_WEBHOOK para actualizar con un clic." },
      { status: 503 }
    );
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
