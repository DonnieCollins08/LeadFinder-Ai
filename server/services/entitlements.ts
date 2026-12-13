// Server-side entitlement engine. The client never decides what a user may see.
import { config } from '../config';
import { one, q } from '../db';
import type { SessionUser } from './auth';

export type PlanState = 'anonymous' | 'free_available' | 'free_exhausted' | 'pro' | 'past_due' | 'canceled' | 'admin';
export type Entitlement = {
  state: PlanState;
  plan: 'none' | 'free' | 'pro';
  tier: 'free' | 'pro' | 'business';
  isPro: boolean;
  isBusiness: boolean;
  isAdmin: boolean;
  dailyLimit: number | null;
  usedToday: number;
  remainingToday: number | null;
  periodDate: string | null;
  timezone: string;
  resetsAt: string | null;
  subscription: null | { status: string; provider: string; plan: 'pro' | 'business'; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean };
  upgradeUrl: string;
  priceLabel: string;
};

const PRO_STATUSES = ['active', 'trialing'];

export function upgradeUrl(returnTo?: string) {
  return returnTo ? `/pricing?returnTo=${encodeURIComponent(returnTo)}` : '/pricing';
}

export async function currentPeriod(tz: string): Promise<{ periodDate: string; resetsAt: string }> {
  const r = await one<{ d: string; r: string }>(
    `select (now() at time zone $1)::date::text as d,
            to_char(((date_trunc('day', now() at time zone $1) + interval '1 day') at time zone $1) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as r`, [tz]);
  return { periodDate: r!.d, resetsAt: r!.r };
}

export async function getEntitlement(user: SessionUser | null, returnTo?: string): Promise<Entitlement> {
  const base = { upgradeUrl: upgradeUrl(returnTo), priceLabel: `${config.proPriceLabel}/month` };
  if (!user) return { ...base, state: 'anonymous', plan: 'none', tier: 'free', isPro: false, isBusiness: false, isAdmin: false, dailyLimit: config.freeDailyLeads, usedToday: 0, remainingToday: 0, periodDate: null, timezone: 'UTC', resetsAt: null, subscription: null };
  const sub = await one<any>(
    `select status, provider, plan, current_period_end, cancel_at_period_end from subscriptions
     where user_id=$1 order by (status = any($2)) desc, updated_at desc limit 1`, [user.id, PRO_STATUSES]);
  // Pro = Stripe/webhook-synced status is active/trialing AND the paid period has not lapsed (1 day grace).
  const proActive = !!sub && PRO_STATUSES.includes(sub.status) && (!sub.current_period_end || new Date(sub.current_period_end).getTime() + 864e5 > Date.now());
  const subscription = sub ? { status: sub.status, provider: sub.provider, plan: sub.plan, currentPeriodEnd: sub.current_period_end, cancelAtPeriodEnd: sub.cancel_at_period_end } : null;
  const isAdmin = user.role === 'admin';
  if (proActive || isAdmin) {
    const tier = proActive && sub.plan === 'business' ? 'business' : 'pro';
    return { ...base, state: isAdmin && !proActive ? 'admin' : 'pro', plan: 'pro', tier, isPro: true, isBusiness: tier === 'business', isAdmin, dailyLimit: null, usedToday: 0, remainingToday: null, periodDate: null, timezone: user.timezone, resetsAt: null, subscription };
  }
  const { periodDate, resetsAt } = await currentPeriod(user.timezone);
  const used = (await one<{ n: number }>(`select unlocked_count as n from lead_usage_periods where user_id=$1 and period_date=$2`, [user.id, periodDate]))?.n || 0;
  const remaining = Math.max(0, config.freeDailyLeads - used);
  let state: PlanState = remaining > 0 ? 'free_available' : 'free_exhausted';
  if (sub?.status === 'past_due' || sub?.status === 'unpaid') state = 'past_due';
  else if (sub?.status === 'canceled' && remaining > 0) state = 'canceled';
  return { ...base, state, plan: 'free', tier: 'free', isPro: false, isBusiness: false, isAdmin, dailyLimit: config.freeDailyLeads, usedToday: used, remainingToday: remaining, periodDate, timezone: user.timezone, resetsAt, subscription };
}

export async function isUnlocked(userId: string, businessId: number) {
  return !!(await one(`select 1 from lead_unlocks where user_id=$1 and business_id=$2`, [userId, businessId]));
}

export async function unlockedSet(userId: string, ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await q<{ business_id: number }>(`select business_id from lead_unlocks where user_id=$1 and business_id = any($2::bigint[])`, [userId, ids]);
  return new Set(rows.map((r) => r.business_id));
}

export type UnlockResult = { status: 'unlocked' | 'already' | 'limit' | 'pro'; entitlement: Entitlement };

/** Atomically unlock a lead. Pro users are recorded (for history) but never limited. */
export async function unlockLead(user: SessionUser, businessId: number, returnTo?: string): Promise<UnlockResult> {
  const ent = await getEntitlement(user, returnTo);
  if (ent.isPro) {
    await q(`insert into lead_unlocks (user_id, business_id, period_date, plan) values ($1,$2,(now() at time zone $3)::date,'pro') on conflict do nothing`, [user.id, businessId, user.timezone]);
    return { status: 'pro', entitlement: ent };
  }
  const { periodDate } = await currentPeriod(user.timezone);
  const r = await one<{ status: 'unlocked' | 'already' | 'limit' }>(`select * from unlock_lead($1,$2,$3,$4,$5,'free')`,
    [user.id, businessId, periodDate, user.timezone, config.freeDailyLeads]);
  await q(`insert into entitlement_checks (user_id, action, allowed, reason, business_id) values ($1,'unlock',$2,$3,$4)`,
    [user.id, r!.status !== 'limit', r!.status, businessId]);
  return { status: r!.status, entitlement: await getEntitlement(user, returnTo) };
}

export async function logDenied(userId: string | null, action: string, reason: string, businessId?: number) {
  await q(`insert into entitlement_checks (user_id, action, allowed, reason, business_id) values ($1,$2,false,$3,$4)`, [userId, action, reason, businessId ?? null]);
}
