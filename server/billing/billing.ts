// Billing. One code path updates subscriptions (applySubscription), used by both
// verified Stripe webhooks and the simulated test checkout, so free→Pro entitlement
// sync is exercised identically in development and production.
import crypto from 'node:crypto';
import { billingMode, config } from '../config';
import { one, q } from '../db';
import { randomToken } from '../lib/crypto';

const STRIPE = 'https://api.stripe.com/v1';

function form(obj: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object' && !Array.isArray(v)) out.push(...form(v as any, key));
    else if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? out.push(...form(x, `${key}[${i}]`)) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(x))}`)));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}
export async function stripe(method: 'GET' | 'POST', path: string, params?: Record<string, unknown>, idempotencyKey?: string) {
  if (!config.stripeSecretKey) throw new Error('Stripe is not configured');
  if (config.stripeSecretKey.startsWith('sk_live') && process.env.ALLOW_LIVE_PAYMENTS !== 'yes') throw new Error('Live Stripe keys are blocked until the owner approves live payments.');
  const body = params ? form(params).join('&') : undefined;
  const url = method === 'GET' && body ? `${STRIPE}${path}?${body}` : `${STRIPE}${path}`;
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${config.stripeSecretKey}`, 'Content-Type': 'application/x-www-form-urlencoded', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) }, body: method === 'POST' ? body : undefined });
  const j: any = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${j?.error?.message || r.status}`);
  return j;
}

export type Plan = 'pro' | 'business';
export type SubUpdate = { userId: string; provider: 'stripe' | 'simulated'; plan?: Plan; subscriptionId: string; customerId?: string | null; status: string; priceId?: string | null;
  periodStart?: Date | null; periodEnd?: Date | null; cancelAtPeriodEnd?: boolean; canceledAt?: Date | null };

export async function applySubscription(u: SubUpdate) {
  await q(`insert into subscriptions (user_id, provider, provider_subscription_id, provider_customer_id, status, price_id, current_period_start, current_period_end, cancel_at_period_end, canceled_at, plan)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11,'pro'))
    on conflict (provider_subscription_id) do update set status=excluded.status, plan=coalesce($11, subscriptions.plan), price_id=coalesce(excluded.price_id, subscriptions.price_id),
      current_period_start=coalesce(excluded.current_period_start, subscriptions.current_period_start), current_period_end=coalesce(excluded.current_period_end, subscriptions.current_period_end),
      cancel_at_period_end=excluded.cancel_at_period_end, canceled_at=excluded.canceled_at, provider_customer_id=coalesce(excluded.provider_customer_id, subscriptions.provider_customer_id), updated_at=now()`,
    [u.userId, u.provider, u.subscriptionId, u.customerId ?? null, u.status, u.priceId ?? null, u.periodStart ?? null, u.periodEnd ?? null, !!u.cancelAtPeriodEnd, u.canceledAt ?? null, u.plan ?? null]);
  await q(`insert into audit_logs (actor_user_id, action, target, details) values ($1,'subscription.sync',$2,$3)`, [u.userId, u.subscriptionId, JSON.stringify({ status: u.status, provider: u.provider, plan: u.plan })]);
}

export async function recordPayment(p: { userId: string; provider: string; invoiceId: string; amountCents: number; currency: string; status: string; url?: string | null; paidAt?: Date | null }) {
  await q(`insert into payments (user_id, provider, provider_invoice_id, amount_cents, currency, status, hosted_invoice_url, paid_at) values ($1,$2,$3,$4,$5,$6,$7,$8)
    on conflict (provider_invoice_id) do update set status=excluded.status, paid_at=coalesce(excluded.paid_at, payments.paid_at)`,
    [p.userId, p.provider, p.invoiceId, p.amountCents, p.currency, p.status, p.url ?? null, p.paidAt ?? null]);
}

export async function createCheckout(user: { id: string; email: string }, returnTo: string, plan: Plan = 'pro'): Promise<{ url: string; mode: string }> {
  const mode = billingMode();
  if (mode === 'disabled') throw new Error('Billing is not configured.');
  const existing = await one<{ plan: Plan }>(`select plan from subscriptions where user_id=$1 and status in ('active','trialing') and (current_period_end is null or current_period_end > now()) order by updated_at desc limit 1`, [user.id]);
  if (existing) {
    if (existing.plan === plan) return { url: `/app/billing?already=1`, mode };
    // Plan change: Stripe handles proration in its customer portal; simulated mode switches directly.
    if (mode === 'simulated') { await switchSimulatedPlan(user.id, plan); return { url: `/app/billing?changed=${plan}`, mode }; }
    return { url: (await portalUrl(user.id, '/app/billing')) || '/app/billing', mode };
  }
  if (mode === 'simulated') {
    const id = `sim_cs_${randomToken(12)}`;
    await q(`insert into checkout_sessions (id, user_id, provider, return_to, plan) values ($1,$2,'simulated',$3,$4)`, [id, user.id, returnTo, plan]);
    return { url: `/checkout/test/${id}`, mode };
  }
  let customer = (await one<{ stripe_customer_id: string | null }>(`select stripe_customer_id from users where id=$1`, [user.id]))?.stripe_customer_id;
  if (!customer) {
    const c = await stripe('POST', '/customers', { email: user.email, metadata: { user_id: user.id } }, `cust-${user.id}`);
    customer = c.id as string;
    await q(`update users set stripe_customer_id=$2 where id=$1`, [user.id, customer]);
  }
  const p = config.plans[plan];
  const lineItem = p.priceId
    ? { price: p.priceId, quantity: 1 }
    : { quantity: 1, price_data: { currency: 'usd', unit_amount: p.cents, recurring: { interval: 'month' }, product_data: { name: `${config.appName} ${p.name}` } } };
  const s = await stripe('POST', '/checkout/sessions', {
    mode: 'subscription', customer, client_reference_id: user.id, line_items: [lineItem],
    success_url: `${config.appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}&returnTo=${encodeURIComponent(returnTo)}`,
    cancel_url: `${config.appUrl}/pricing?canceled=1&returnTo=${encodeURIComponent(returnTo)}`,
    subscription_data: { metadata: { user_id: user.id, plan } }, metadata: { user_id: user.id, plan }, allow_promotion_codes: 'false',
  });
  await q(`insert into checkout_sessions (id, user_id, provider, return_to, plan) values ($1,$2,'stripe',$3,$4) on conflict do nothing`, [s.id, user.id, returnTo, plan]);
  return { url: s.url, mode };
}

export async function completeSimulatedCheckout(sessionId: string, userId: string, outcome: 'success' | 'card_declined') {
  const cs = await one<any>(`select * from checkout_sessions where id=$1 and user_id=$2 and provider='simulated'`, [sessionId, userId]);
  if (!cs) return { ok: false as const, error: 'Checkout session not found.' };
  if (cs.status === 'complete') return { ok: true as const, returnTo: cs.return_to };
  if (outcome === 'card_declined') return { ok: false as const, error: 'Your card was declined (simulated). No subscription was created.' };
  const now = new Date(); const end = new Date(now); end.setMonth(end.getMonth() + 1);
  const subId = `sim_sub_${randomToken(10)}`;
  // Route through the same event handler a Stripe webhook would hit.
  await handleBillingEvent({ id: `sim_evt_${randomToken(10)}`, type: 'customer.subscription.created', provider: 'simulated',
    data: { userId, subscriptionId: subId, status: 'active', periodStart: now, periodEnd: end, plan: cs.plan } });
  await handleBillingEvent({ id: `sim_evt_${randomToken(10)}`, type: 'invoice.paid', provider: 'simulated',
    data: { userId, invoiceId: `sim_in_${randomToken(10)}`, amountCents: config.plans[cs.plan as Plan].cents, currency: 'usd', paidAt: now } });
  await q(`update checkout_sessions set status='complete', completed_at=now() where id=$1`, [sessionId]);
  return { ok: true as const, returnTo: cs.return_to };
}

type NormalizedEvent = { id: string; type: string; provider: 'stripe' | 'simulated'; data: any };

/** Idempotent: each provider event id is processed once. */
export async function handleBillingEvent(ev: NormalizedEvent) {
  const fresh = await one(`insert into webhook_events (id, provider, type) values ($1,$2,$3) on conflict (id) do nothing returning id`, [ev.id, ev.provider, ev.type]);
  if (!fresh) return { duplicate: true };
  try {
    if (ev.provider === 'simulated') {
      const d = ev.data;
      if (ev.type.startsWith('customer.subscription.')) await applySubscription({ userId: d.userId, provider: 'simulated', plan: d.plan, subscriptionId: d.subscriptionId, status: d.status, periodStart: d.periodStart, periodEnd: d.periodEnd, cancelAtPeriodEnd: d.cancelAtPeriodEnd, canceledAt: d.canceledAt });
      if (ev.type === 'invoice.paid' || ev.type === 'invoice.payment_failed') await recordPayment({ userId: d.userId, provider: 'simulated', invoiceId: d.invoiceId, amountCents: d.amountCents, currency: d.currency, status: ev.type === 'invoice.paid' ? 'paid' : 'failed', paidAt: d.paidAt });
    } else await handleStripeEvent(ev.type, ev.data);
    await q(`update webhook_events set processed_at=now() where id=$1`, [ev.id]);
    return { duplicate: false };
  } catch (e: any) {
    await q(`update webhook_events set error=$2 where id=$1`, [ev.id, String(e?.message || e)]);
    // Allow Stripe to retry: remove the idempotency marker on failure.
    await q(`delete from webhook_events where id=$1 and processed_at is null`, [ev.id]);
    throw e;
  }
}

async function userForStripe(obj: any): Promise<string | null> {
  const meta = obj?.metadata?.user_id || obj?.client_reference_id || obj?.subscription_details?.metadata?.user_id;
  if (meta) return meta;
  const cust = typeof obj?.customer === 'string' ? obj.customer : obj?.customer?.id;
  if (cust) return (await one<{ id: string }>(`select id from users where stripe_customer_id=$1`, [cust]))?.id || null;
  return null;
}
const ts = (n?: number | null) => (n ? new Date(n * 1000) : null);

export function planForStripe(sub: any): Plan {
  const item = sub.items?.data?.[0];
  const priceId = item?.price?.id;
  if (priceId && priceId === config.plans.business.priceId) return 'business';
  if (priceId && priceId === config.plans.pro.priceId) return 'pro';
  if (sub.metadata?.plan === 'business' || item?.price?.unit_amount === config.plans.business.cents) return 'business';
  return 'pro';
}

async function syncStripeSubscription(sub: any, userId: string) {
  const item = sub.items?.data?.[0];
  await applySubscription({ userId, provider: 'stripe', plan: planForStripe(sub), subscriptionId: sub.id, customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
    status: sub.status, priceId: item?.price?.id, periodStart: ts(item?.current_period_start ?? sub.current_period_start), periodEnd: ts(item?.current_period_end ?? sub.current_period_end),
    cancelAtPeriodEnd: !!sub.cancel_at_period_end, canceledAt: ts(sub.canceled_at) });
}

async function handleStripeEvent(type: string, obj: any) {
  const userId = await userForStripe(obj);
  if (!userId) return;
  switch (type) {
    case 'checkout.session.completed':
      if (obj.subscription) await syncStripeSubscription(await stripe('GET', `/subscriptions/${obj.subscription}`), userId);
      await q(`update checkout_sessions set status='complete', completed_at=now() where id=$1`, [obj.id]);
      break;
    case 'customer.subscription.created': case 'customer.subscription.updated': case 'customer.subscription.deleted':
      await syncStripeSubscription(obj, userId); break;
    case 'invoice.paid': case 'invoice.payment_failed':
      await recordPayment({ userId, provider: 'stripe', invoiceId: obj.id, amountCents: obj.amount_paid || obj.amount_due, currency: obj.currency, status: type === 'invoice.paid' ? 'paid' : 'failed', url: obj.hosted_invoice_url, paidAt: ts(obj.status_transitions?.paid_at) });
      { const subId = obj.subscription || obj.parent?.subscription_details?.subscription; if (subId) await syncStripeSubscription(await stripe('GET', `/subscriptions/${subId}`), userId); }
      break;
  }
}

/** Verifies the Stripe-Signature header (HMAC-SHA256, 5-minute tolerance). */
export function verifyStripeSignature(payload: string, header: string | undefined, secret: string, toleranceSec = 300, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]).filter((x) => x.length === 2).map(([k, v]) => [k.trim(), v]));
  const t = Number(parts.t);
  if (!t || Math.abs(nowSec - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  const sigs = header.split(',').filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

export async function portalUrl(userId: string, returnPath: string) {
  if (billingMode() !== 'stripe') return null;
  const cust = (await one<{ c: string }>(`select stripe_customer_id c from users where id=$1`, [userId]))?.c;
  if (!cust) return null;
  const s = await stripe('POST', '/billing_portal/sessions', { customer: cust, return_url: `${config.appUrl}${returnPath}` });
  return s.url as string;
}

/** Simulated-mode subscription management (cancel / resume / fail renewal) for testing. */
export async function simulatedManage(userId: string, action: 'cancel' | 'resume' | 'fail_renewal' | 'expire') {
  const sub = await one<any>(`select * from subscriptions where user_id=$1 and provider='simulated' order by updated_at desc limit 1`, [userId]);
  if (!sub) return false;
  const base = { userId, subscriptionId: sub.provider_subscription_id, periodStart: sub.current_period_start, periodEnd: sub.current_period_end, plan: sub.plan };
  const id = `sim_evt_${randomToken(10)}`;
  if (action === 'cancel') await handleBillingEvent({ id, type: 'customer.subscription.updated', provider: 'simulated', data: { ...base, status: sub.status, cancelAtPeriodEnd: true } });
  if (action === 'resume') await handleBillingEvent({ id, type: 'customer.subscription.updated', provider: 'simulated', data: { ...base, status: 'active', cancelAtPeriodEnd: false } });
  if (action === 'fail_renewal') {
    await handleBillingEvent({ id, type: 'customer.subscription.updated', provider: 'simulated', data: { ...base, status: 'past_due' } });
    await handleBillingEvent({ id: id + 'i', type: 'invoice.payment_failed', provider: 'simulated', data: { userId, invoiceId: `sim_in_${randomToken(10)}`, amountCents: config.plans[sub.plan as Plan].cents, currency: 'usd' } });
  }
  if (action === 'expire') await handleBillingEvent({ id, type: 'customer.subscription.deleted', provider: 'simulated', data: { ...base, status: 'canceled', canceledAt: new Date() } });
  return true;
}

export async function switchSimulatedPlan(userId: string, plan: Plan) {
  const sub = await one<any>(`select * from subscriptions where user_id=$1 and provider='simulated' order by updated_at desc limit 1`, [userId]);
  if (!sub) return false;
  await handleBillingEvent({ id: `sim_evt_${randomToken(10)}`, type: 'customer.subscription.updated', provider: 'simulated',
    data: { userId, subscriptionId: sub.provider_subscription_id, status: sub.status, plan, periodStart: sub.current_period_start, periodEnd: sub.current_period_end, cancelAtPeriodEnd: sub.cancel_at_period_end } });
  return true;
}
