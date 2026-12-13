const ipBuckets = new Map<string, { count: number; resetAt: number }>();

const CLEANUP_INTERVAL_MS = 60_000;
let lastCleanup = Date.now();

function cleanup(now: number) {
  for (const [key, entry] of ipBuckets) {
    if (entry.resetAt < now) ipBuckets.delete(key);
  }
  lastCleanup = now;
}

export function checkRateLimit(identifier: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  if (now - lastCleanup > CLEANUP_INTERVAL_MS) cleanup(now);
  const entry = ipBuckets.get(identifier);
  if (!entry || entry.resetAt < now) {
    ipBuckets.set(identifier, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}
