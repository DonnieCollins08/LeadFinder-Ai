import { Hono } from 'hono';
import { billingMode, config } from '../config';
import { one, q } from '../db';
import type { AppEnv } from '../env';
import { ApiError, bad, body, safeReturnTo, z } from '../lib/http';
import { limit, requireUser } from '../lib/guards';
import { completeSimulatedCheckout, createCheckout, handleBillingEvent, portalUrl, simulatedManage, verifyStripeSignature } from '../billing/billing';
import { getEntitlement } from '../services/entitlements';

export const billingRoutes = new Hono<AppEnv>();

billingRoutes.get('/config', (c) => c.json({ mode: billingMode(), price: config.proPriceLabel, priceCents: config.proPriceCents, plans: Object.fromEntries(Object.entries(config.plans).map(([k, v]) => [k, { name: v.name, cents: v.cents, label: v.label }])), testMode: billingMode() !== 'stripe' || config.stripeSecretKey.startsWith('sk_test') }));

billingRoutes.post('/upgrade-click', async (c) => {
  const b = await body(c, z.object({ source: z.string().max(60) }));
  await q(`insert into upgrade_clicks (user_id, source) values ($1,$2)`, [c.get('user')?.id || null, b.source]);
  return c.json({ ok: true });
});

billingRoutes.post('/checkout', requireUser, limit('write'), async (c) => {
  const b = await body(c, z.object({ returnTo: z.string().max(2000).optional(), plan: z.enum(['pro', 'business']).optional() }).default({}));
  const u = c.get('user')!;
  const r = await createCheckout(u, safeReturnTo(b.returnTo, '/app'), b.plan || 'pro');
  return c.json(r);
});

billingRoutes.get('/checkout/:id', requireUser, async (c) => {
  const cs = await one<any>(`select id, status, provider, return_to, plan, created_at from checkout_sessions where id=$1 and user_id=$2`, [c.req.param('id'), c.get('user')!.id]);
  if (!cs) throw new ApiError(404, 'not_found', 'Checkout session not found.');
  const p = config.plans[cs.plan as 'pro' | 'business'];
  return c.json({ session: cs, price: p.label, planName: p.name });
});

billingRoutes.post('/simulated/:id/complete', requireUser, limit('write'), async (c) => {
  if (billingMode() !== 'simulated') throw bad('Simulated checkout is disabled.');
  const b = await body(c, z.object({ outcome: z.enum(['success', 'card_declined']) }));
  const r = await completeSimulatedCheckout(c.req.param('id')!, c.get('user')!.id, b.outcome);
  if (!r.ok) return c.json({ error: 'payment_failed', message: r.error }, 402);
  return c.json({ ok: true, returnTo: safeReturnTo(r.returnTo, '/app'), entitlement: await getEntitlement(c.get('user')!) });
});

billingRoutes.post('/simulated/manage', requireUser, limit('write'), async (c) => {
  if (billingMode() !== 'simulated') throw bad('Simulated billing is disabled.');
  const b = await body(c, z.object({ action: z.enum(['cancel', 'resume', 'fail_renewal', 'expire']) }));
  if (!(await simulatedManage(c.get('user')!.id, b.action))) throw bad('No test subscription found.');
  return c.json({ ok: true, entitlement: await getEntitlement(c.get('user')!) });
});

billingRoutes.post('/portal', requireUser, limit('write'), async (c) => {
  const url = await portalUrl(c.get('user')!.id, '/app/billing');
  if (!url) return c.json({ url: null, message: billingMode() === 'simulated' ? 'Test mode: manage your simulated subscription on this page.' : 'No billing account yet.' });
  return c.json({ url });
});

billingRoutes.get('/status', requireUser, async (c) => {
  const u = c.get('user')!;
  const payments = await q(`select provider_invoice_id as id, amount_cents, currency, status, hosted_invoice_url, paid_at, created_at, provider from payments where user_id=$1 order by created_at desc limit 50`, [u.id]);
  return c.json({ entitlement: await getEntitlement(u), payments, mode: billingMode() });
});

// Stripe webhook: raw body + signature verification + idempotent processing.
billingRoutes.post('/webhook', async (c) => {
  if (!config.stripeWebhookSecret) return c.json({ error: 'not_configured' }, 400);
  const raw = await c.req.text();
  if (raw.length > 1_000_000) return c.json({ error: 'too_large' }, 413);
  if (!verifyStripeSignature(raw, c.req.header('stripe-signature'), config.stripeWebhookSecret)) {
    await q(`insert into abuse_events (kind, ip_hash) values ('webhook_bad_signature',$1)`, [c.get('ipHash')]);
    return c.json({ error: 'invalid_signature' }, 400);
  }
  const ev = JSON.parse(raw);
  if (ev.livemode && process.env.ALLOW_LIVE_PAYMENTS !== 'yes') return c.json({ error: 'live_mode_disabled' }, 400);
  const r = await handleBillingEvent({ id: ev.id, type: ev.type, provider: 'stripe', data: ev.data?.object });
  return c.json({ received: true, duplicate: r.duplicate });
});
