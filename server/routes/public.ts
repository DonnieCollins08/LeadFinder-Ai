import { Hono } from 'hono';
import { config } from '../config';
import { one, q } from '../db';
import type { AppEnv } from '../env';
import { body, z } from '../lib/http';
import { limit } from '../lib/guards';
import { SERVICES, OPPORTUNITY_LABELS } from '../services/scoring';
import { DEMO_BUSINESSES } from '../services/demo-data';
import { getEntitlement } from '../services/entitlements';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get('/meta', async (c) => {
  const categories = await q(`select slug, name, group_name from industry_categories order by group_name, name`);
  const coverage = await q(`select b.state, count(*)::int as businesses, max(j.finished_at) as last_import from businesses b
    left join import_jobs j on j.region=b.state and j.status='succeeded' where b.is_active and b.duplicate_of is null and b.removed_at is null group by b.state order by b.state`);
  return c.json({
    appName: config.appName, price: config.proPriceLabel, plans: { pro: { label: config.plans.pro.label, cents: config.plans.pro.cents }, business: { label: config.plans.business.label, cents: config.plans.business.cents } }, freeDailyLeads: config.freeDailyLeads, categories, coverage,
    services: SERVICES.map((s) => ({ slug: s.slug, name: s.name })), opportunities: Object.entries(OPPORTUNITY_LABELS).map(([code, label]) => ({ code, label })),
    websiteStatuses: [
      { code: 'verified', label: 'Website verified' }, { code: 'no_website_found', label: 'No website found' }, { code: 'unavailable', label: 'Website appears unavailable' },
      { code: 'social_only', label: 'Social media only' }, { code: 'unknown', label: 'Website status unknown' }, { code: 'conflicting', label: 'Conflicting website info' },
    ],
    authProvider: config.authProvider, supabase: config.authProvider === 'supabase' ? { url: config.supabaseUrl, anonKey: config.supabaseAnonKey } : null,
  });
});

/** Fictional demo data, clearly labelled. Never mixed with the real business database. */
publicRoutes.get('/demo/search', limit('public'), (c) => {
  const cat = c.req.query('category'); const op = c.req.query('opportunity'); const st = c.req.query('state');
  let rows = DEMO_BUSINESSES;
  if (st) rows = rows.filter((r) => r.state === st);
  if (cat) rows = rows.filter((r) => r.category === cat);
  if (op) rows = rows.filter((r) => r.opportunities.some((o) => o.code === op));
  return c.json({ fictional: true, notice: 'Demo data: every business below is fictional and exists only to show how LeadFinder works.', results: rows });
});

publicRoutes.post('/support', limit('public'), async (c) => {
  const b = await body(c, z.object({ email: z.string().trim().email().max(254), topic: z.enum(['general', 'billing', 'data', 'bug', 'privacy']), message: z.string().trim().min(5).max(5000), website: z.string().max(0).optional() }));
  const u = c.get('user');
  const priority = u ? (await getEntitlement(u)).isBusiness : false;
  await q(`insert into support_messages (user_id, email, topic, message, priority) values ($1,$2,$3,$4,$5)`, [u?.id || null, b.email, b.topic, b.message, priority]);
  return c.json({ ok: true, message: priority ? 'Thanks. As a Business customer your message is prioritized; we aim to reply within 1 business day.' : 'Thanks. We received your message and will reply by email.' });
});

publicRoutes.post('/data-requests', limit('public'), async (c) => {
  const b = await body(c, z.object({ businessId: z.number().int().positive().optional(), kind: z.enum(['correction', 'removal']), email: z.string().trim().email().max(254), message: z.string().trim().min(5).max(5000) }));
  if (b.businessId && !(await one(`select 1 from businesses where id=$1`, [b.businessId]))) return c.json({ error: 'not_found', message: 'Business not found.' }, 404);
  await q(`insert into correction_requests (business_id, kind, requester_email, message) values ($1,$2,$3,$4)`, [b.businessId ?? null, b.kind, b.email, b.message]);
  return c.json({ ok: true, message: 'Request received. We review correction and removal requests within 7 days.' });
});

publicRoutes.get('/health', async (c) => {
  const db = await one<{ ok: number }>(`select 1 as ok`).catch(() => null);
  return c.json({ ok: !!db, time: new Date().toISOString() }, db ? 200 : 503);
});

// Dev-only mailbox so verification/reset emails can be tested without an email provider.
publicRoutes.get('/dev/mailbox', async (c) => {
  if (config.nodeEnv === 'production' || config.resendApiKey) return c.json({ error: 'not_found' }, 404);
  const to = c.req.query('to');
  return c.json({ emails: await q(`select id, to_email, subject, body, created_at from outbound_emails where ($1::text is null or to_email=$1) order by id desc limit 20`, [to || null]) });
});
