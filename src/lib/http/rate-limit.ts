const MAX_BUCKETS = 4096;
const MAX_IP_LENGTH = 128;

const buckets = new Map<string, number[]>();

function normalizeIp(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_IP_LENGTH);
}

export function clientIp(request: Request): string {
  const vercel = normalizeIp(request.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? null);
  if (vercel) return vercel;
  const realIp = normalizeIp(request.headers.get("x-real-ip"));
  if (realIp) return realIp;
  const forwarded = normalizeIp(request.headers.get("x-forwarded-for")?.split(",")[0] ?? null);
  return forwarded ?? "unknown";
}

function pruneExpired(now: number, windowMs: number): void {
  const cutoff = now - windowMs;
  for (const [key, timestamps] of buckets) {
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
    if (timestamps.length === 0) buckets.delete(key);
  }
}

function ensureCapacity(now: number, windowMs: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  pruneExpired(now, windowMs);
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

/** Bounded sliding-window rate limiter in memory (per instance). */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfterSec: number } {
  const cutoff = now - windowMs;
  let timestamps = buckets.get(key);

  if (timestamps) {
    // Move active key to the end so eviction drops least-recently-used keys.
    buckets.delete(key);
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
  } else {
    ensureCapacity(now, windowMs);
    timestamps = [];
  }

  if (timestamps.length >= limit) {
    buckets.set(key, timestamps);
    const oldest = timestamps[0] ?? now;
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);
  return { ok: true };
}

export function resetRateLimits(): void {
  buckets.clear();
}

export function rateLimitResponse(retryAfterSec: number): Response {
  return Response.json(
    { error: "rate_limited", retryAfterSec },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSec) },
    },
  );
}
