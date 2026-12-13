export interface CoreUpdateStatus {
  upstreamRepo: string;
  currentSha: string | null;
  currentVersion: string;
  latestSha: string | null;
  latestMessage: string | null;
  latestDate: string | null;
  latestUrl: string | null;
  updateAvailable: boolean;
  error: string | null;
  selfUpdateMode: "github-sync" | "coolify-webhook" | "none";
}

export async function checkCoreUpdate(): Promise<CoreUpdateStatus> {
  const upstreamRepo = process.env.EASY_SHOP_UPSTREAM_REPO || "konstantinWDK/easy-shop";
  const currentSha = process.env.EASY_SHOP_CORE_SHA || process.env.SOURCE_COMMIT || null;
  const currentVersion = process.env.npm_package_version || "1.0.0";

  const selfUpdateMode: CoreUpdateStatus["selfUpdateMode"] =
    process.env.GITHUB_SYNC_REPO && process.env.GITHUB_SYNC_TOKEN
      ? "github-sync"
      : process.env.COOLIFY_DEPLOY_WEBHOOK
      ? "coolify-webhook"
      : "none";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${upstreamRepo}/commits/main`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "easy-shop-updater",
      },
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        upstreamRepo,
        currentSha,
        currentVersion,
        latestSha: null,
        latestMessage: null,
        latestDate: null,
        latestUrl: `https://github.com/${upstreamRepo}`,
        updateAvailable: false,
        error: `GitHub respondió HTTP ${res.status}`,
        selfUpdateMode,
      };
    }

    const data = (await res.json()) as {
      sha?: string;
      html_url?: string;
      commit?: { message?: string; author?: { date?: string } };
    };

    const latestSha = data.sha || null;
    const latestMessage = data.commit?.message?.split("\n")[0] || null;
    const latestDate = data.commit?.author?.date || null;
    const updateAvailable = Boolean(
      currentSha &&
        latestSha &&
        !latestSha.toLowerCase().startsWith(currentSha.toLowerCase()) &&
        !currentSha.toLowerCase().startsWith(latestSha.toLowerCase())
    );

    return {
      upstreamRepo,
      currentSha,
      currentVersion,
      latestSha,
      latestMessage,
      latestDate,
      latestUrl: data.html_url || `https://github.com/${upstreamRepo}`,
      updateAvailable,
      error: null,
      selfUpdateMode,
    };
  } catch (err) {
    return {
      upstreamRepo,
      currentSha,
      currentVersion,
      latestSha: null,
      latestMessage: null,
      latestDate: null,
      latestUrl: `https://github.com/${upstreamRepo}`,
      updateAvailable: false,
      error: err instanceof Error ? err.message : "No se pudo consultar GitHub",
      selfUpdateMode,
    };
  }
}
