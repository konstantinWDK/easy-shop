export type TrackingCheckpoint = {
  time: number;
  timeFormatted: string;
  title: string;
  description: string;
  actionCode?: string;
  nodeDesc?: string;
};

export type LiveTrackingResult = {
  ok: boolean;
  trackingNumber: string;
  status: string;
  statusDesc: string;
  carrier: string;
  carrierPhone?: string;
  originCountry?: string;
  destCountry?: string;
  checkpoints: TrackingCheckpoint[];
  latestEvent?: string;
  latestEventTime?: string;
  error?: string;
};

export async function fetchLiveTracking(trackingNumber: string): Promise<LiveTrackingResult> {
  const clean = (trackingNumber || "").trim();
  if (!clean || clean.length < 5) {
    return {
      ok: false,
      trackingNumber: clean,
      status: "UNKNOWN",
      statusDesc: "Número no válido",
      carrier: "Operador logístico",
      checkpoints: [],
      error: "Número de seguimiento no válido",
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(`https://global.cainiao.com/global/detail.json?mailNos=${encodeURIComponent(clean)}&lang=es`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        ok: false,
        trackingNumber: clean,
        status: "UNKNOWN",
        statusDesc: "No disponible temporalmente",
        carrier: "Operador logístico",
        checkpoints: [],
        error: `HTTP ${res.status}`,
      };
    }

    const data = await res.json().catch(() => null);
    const mod = data?.module?.[0];
    if (!mod) {
      return {
        ok: false,
        trackingNumber: clean,
        status: "PENDING",
        statusDesc: "Registrado en el sistema logístico",
        carrier: "Operador logístico",
        checkpoints: [],
      };
    }

    const checkpoints: TrackingCheckpoint[] = Array.isArray(mod.detailList)
      ? mod.detailList.map((d: any) => {
          const t = Number(d.time) || Date.now();
          const dObj = new Date(t);
          const timeFormatted = d.timeStr || dObj.toLocaleString("es-ES", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          const description = (d.standerdDesc || d.desc || "").trim();
          const title = (d.group?.nodeDesc || d.descTitle || "Actualización de envío").replace(":", "").trim();
          return {
            time: t,
            timeFormatted,
            title,
            description,
            actionCode: d.actionCode,
            nodeDesc: d.group?.nodeDesc,
          };
        })
      : [];

    const latest = checkpoints[0];
    const carrier = mod.destCpInfo?.cpName || "Operador logístico internacional";

    return {
      ok: true,
      trackingNumber: clean,
      status: mod.status || "DELIVERING",
      statusDesc: mod.statusDesc || (checkpoints.length ? "En tránsito" : "En preparación"),
      carrier,
      carrierPhone: mod.destCpInfo?.phone ? String(mod.destCpInfo.phone).split("\n")[0].trim() : undefined,
      originCountry: mod.originCountry,
      destCountry: mod.destCountry,
      checkpoints,
      latestEvent: latest?.description,
      latestEventTime: latest?.timeFormatted,
    };
  } catch (err) {
    return {
      ok: false,
      trackingNumber: clean,
      status: "ERROR",
      statusDesc: "En preparación / Pendiente de actualización",
      carrier: "Operador logístico",
      checkpoints: [],
      error: (err as Error).message,
    };
  }
}
