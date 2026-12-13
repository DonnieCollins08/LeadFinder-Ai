// In-process abuse safeguards. These are per-minute burst limits and concurrency caps,
// NOT monthly quotas: a person searching by hand never reaches them. Published in the
// Acceptable Use Policy. For multi-instance deployments, swap for a shared store.
type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();
const inflight = new Map<string, number>();

export const LIMITS = {
  search: { perMinute: 40, burst: 15 },
  detail: { perMinute: 150, burst: 40 },
  unlock: { perMinute: 30, burst: 10 },
  auth: { perMinute: 10, burst: 10 },
  export: { perMinute: 10, burst: 5 },
  pitch: { perMinute: 30, burst: 10 },
  check: { perMinute: 6, burst: 3 },
  write: { perMinute: 120, burst: 40 },
  public: { perMinute: 30, burst: 10 },
} as const;
export const MAX_CONCURRENT_PER_USER = 6;

// Test environments only: RATE_LIMIT_MULTIPLIER relaxes limits for automated test suites.
const MULT = Math.max(1, Number(process.env.RATE_LIMIT_MULTIPLIER || 1));

export function take(kind: keyof typeof LIMITS, key: string): { ok: boolean; retryAfter: number } {
  const base = LIMITS[kind];
  const lim = { perMinute: base.perMinute * MULT, burst: base.burst * MULT };
  const k = `${kind}:${key}`;
  const now = Date.now();
  const rate = lim.perMinute / 60000;
  const b = buckets.get(k) || { tokens: lim.burst, at: now };
  b.tokens = Math.min(lim.burst, b.tokens + (now - b.at) * rate);
  b.at = now;
  if (b.tokens < 1) { buckets.set(k, b); return { ok: false, retryAfter: Math.ceil((1 - b.tokens) / rate / 1000) }; }
  b.tokens -= 1;
  buckets.set(k, b);
  return { ok: true, retryAfter: 0 };
}
export function enter(key: string) {
  const n = (inflight.get(key) || 0) + 1;
  if (n > MAX_CONCURRENT_PER_USER) return false;
  inflight.set(key, n);
  return true;
}
export function leave(key: string) {
  const n = (inflight.get(key) || 1) - 1;
  if (n <= 0) inflight.delete(key); else inflight.set(key, n);
}
export function resetLimits() { buckets.clear(); inflight.clear(); }
setInterval(() => { const cut = Date.now() - 10 * 60000; for (const [k, b] of buckets) if (b.at < cut) buckets.delete(k); }, 60000).unref();
