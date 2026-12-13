import type { Context, Next } from 'hono';
import type { AppEnv } from '../env';
import { ApiError, forbidden, unauthorized } from './http';
import { take, enter, leave, LIMITS } from './ratelimit';
import { q } from '../db';
import { getEntitlement } from '../services/entitlements';

export const requireUser = async (c: Context<AppEnv>, next: Next) => {
  if (!c.get('user')) throw unauthorized();
  await next();
};
export const requireAdmin = async (c: Context<AppEnv>, next: Next) => {
  const u = c.get('user');
  if (!u) throw unauthorized();
  if (u.role !== 'admin') { await q(`insert into abuse_events (user_id, kind, ip_hash, details) values ($1,'admin_denied',$2,$3)`, [u.id, c.get('ipHash'), JSON.stringify({ path: c.req.path })]); throw forbidden('Administrator access required.'); }
  await next();
};
/** Pro-only feature gate (enforced server-side). Returns a structured upgrade response. */
export const requirePro = (feature: string) => async (c: Context<AppEnv>, next: Next) => {
  const u = c.get('user');
  if (!u) throw unauthorized();
  const ent = await getEntitlement(u, c.req.header('x-return-to') || undefined);
  if (!ent.isPro) {
    await q(`insert into entitlement_checks (user_id, action, allowed, reason) values ($1,$2,false,'pro_required')`, [u.id, feature]);
    throw new ApiError(402, 'pro_required', `${feature} is included with LeadFinder Pro (${ent.priceLabel}).`, { entitlement: ent, upgradeUrl: ent.upgradeUrl });
  }
  await next();
};
export const limit = (kind: keyof typeof LIMITS) => async (c: Context<AppEnv>, next: Next) => {
  const key = c.get('user')?.id || c.get('ipHash');
  const r = take(kind, key);
  if (!r.ok) {
    q(`insert into abuse_events (user_id, kind, ip_hash, details) values ($1,'rate_limited',$2,$3)`, [c.get('user')?.id || null, c.get('ipHash'), JSON.stringify({ kind, path: c.req.path })]).catch(() => {});
    c.header('Retry-After', String(r.retryAfter));
    throw new ApiError(429, 'rate_limited', `You're going faster than our fair-use safeguard allows (${LIMITS[kind].perMinute} ${kind} requests per minute). Please wait ${r.retryAfter}s. This is not a monthly limit.`);
  }
  await next();
};
export const concurrency = async (c: Context<AppEnv>, next: Next) => {
  const key = c.get('user')?.id || c.get('ipHash');
  if (!enter(key)) throw new ApiError(429, 'too_many_concurrent', 'Too many requests at once from this account. Please wait a moment.');
  try { await next(); } finally { leave(key); }
};
