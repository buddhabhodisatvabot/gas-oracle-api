// Freshness metadata — tracks last update time per chain and computes staleness

const CACHE: Map<string, number> = new Map();
const STALE_THRESHOLD_MS = 30_000; // 30s = stale

export function recordFetch(key: string): void {
  CACHE.set(key, Date.now());
}

export function getFreshness(key: string): {
  last_updated: string;
  staleness_ms: number;
  confidence: number;
} {
  const ts = CACHE.get(key) ?? Date.now();
  const staleness_ms = Date.now() - ts;
  const confidence = staleness_ms > STALE_THRESHOLD_MS
    ? Math.max(0.3, 1 - staleness_ms / 120_000)
    : 1.0;

  return {
    last_updated: new Date(ts).toISOString(),
    staleness_ms,
    confidence: Math.round(confidence * 100) / 100,
  };
}

export function isStale(key: string): boolean {
  const ts = CACHE.get(key);
  if (!ts) return true;
  return Date.now() - ts > STALE_THRESHOLD_MS;
}
