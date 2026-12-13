import { Hono } from 'hono';
import { config } from '../config';
import { one, q } from '../db';
import type { AppEnv } from '../env';
import { ApiError, body, notFound, parseQuery, safeReturnTo, z } from '../lib/http';
import { limit, requirePro, requireUser } from '../lib/guards';
import { getEntitlement, unlockLead, unlockedSet, logDenied } from '../services/entitlements';
import { fullOf, latestCheck, loadBusiness, previewOf, searchBusinesses, searchSchema } from '../services/search';
import { aiRewrite, generatePitch, pitchInputSchema } from '../services/pitches';
import { runCheckForBusiness } from '../services/website-check';

export const leadRoutes = new Hono<AppEnv>();
const idParam = (v: string | undefined) => { const n = Number(v); if (!Number.isSafeInteger(n) || n <= 0) throw notFound('Business not found.'); return n; };

leadRoutes.get('/search', requireUser, limit('search'), async (c) => {
  const u = c.get('user')!;
  const p = parseQuery(c, searchSchema);
  const ent = await getEntitlement(u, c.req.header('x-return-to') ? safeReturnTo(c.req.header('x-return-to')) : undefined);
  // Free users can't match on business names (it would let them guess hidden names).
  const r = await searchBusinesses(p, { matchNames: ent.isPro });
  const unlocked = ent.isPro ? null : await unlockedSet(u.id, r.results.map((x: any) => x.id));
  const saved = new Set((await q<{ business_id: number }>(`select business_id from saved_prospects where user_id=$1 and business_id = any($2::bigint[])`, [u.id, r.results.map((x: any) => x.id)])).map((x) => x.business_id));
  const results = r.results.map((row: any) => {
    const open = ent.isPro || unlocked!.has(row.id);
    return { ...(open ? fullOf(row, { detailedAnalysis: ent.isPro }) : previewOf(row)), locked: !open, unlockedToday: !!unlocked?.has(row.id), saved: saved.has(row.id) };
  });
  await q(`insert into search_history (user_id, params, result_count, duration_ms) values ($1,$2,$3,$4)`, [u.id, JSON.stringify(p), r.total, r.durationMs]);
  return c.json({ results, total: r.total, page: r.page, pageSize: r.pageSize, center: r.center, radiusMiles: r.radiusMiles, notice: r.notice, suggestions: r.suggestions, durationMs: r.durationMs, entitlement: ent });
});

leadRoutes.get('/businesses/:id', requireUser, limit('detail'), async (c) => {
  const u = c.get('user')!;
  const id = idParam(c.req.param('id'));
  const row = await loadBusiness(id);
  if (!row) throw notFound('Business not found.');
  const ent = await getEntitlement(u, safeReturnTo(c.req.query('returnTo'), '/app/search'));
  const open = ent.isPro || !!(await one(`select 1 from lead_unlocks where user_id=$1 and business_id=$2`, [u.id, id]));
  const saved = await one(`select id, status from saved_prospects where user_id=$1 and business_id=$2`, [u.id, id]);
  if (!open) {
    await logDenied(u.id, 'view_detail', 'locked', id);
    return c.json({ business: { ...previewOf(row), locked: true }, entitlement: ent, saved: saved || null });
  }
  // Pro views are recorded (never limited) so "leads you've opened" and the pitch generator include them.
  if (ent.isPro) await q(`insert into lead_unlocks (user_id, business_id, period_date, plan) values ($1,$2,(now() at time zone $3)::date,'pro') on conflict do nothing`, [u.id, id, u.timezone]);
  const check = ent.isPro ? await latestCheck(id) : null;
  return c.json({
    business: { ...fullOf(row, { detailedAnalysis: ent.isPro }), locked: false, attribution: row.attribution, conflictFlags: row.conflict_flags, firstSeen: row.first_seen_at, lastImported: row.last_imported_at,
      websiteCheck: check ? { status: check.status_class, checkedAt: check.checked_at, httpStatus: check.http_status, https: check.https, hasViewport: check.has_viewport, loadMs: check.load_ms, title: check.title,
        metaDescription: check.meta_description, hasH1: check.has_h1, hasBooking: check.has_booking, hasOrdering: check.has_ordering, hasContactInfo: check.has_contact_info, brokenLinks: check.broken_links,
        linksChecked: check.links_checked, accessibility: check.accessibility, socialLinks: check.social_links, evidence: check.evidence, error: check.error } : null },
    entitlement: ent, saved: saved || null,
  });
});

leadRoutes.post('/businesses/:id/unlock', requireUser, limit('unlock'), async (c) => {
  const u = c.get('user')!;
  const id = idParam(c.req.param('id'));
  const b = await body(c, z.object({ returnTo: z.string().max(2000).optional() }).default({}));
  if (!(await one(`select 1 from businesses where id=$1 and removed_at is null and is_active`, [id]))) throw notFound('Business not found.');
  const returnTo = safeReturnTo(b.returnTo, '/app/search');
  const r = await unlockLead(u, id, returnTo);
  if (r.status === 'limit') {
    throw new ApiError(403, 'daily_limit_reached',
      `You've used all ${config.freeDailyLeads} free leads for today. Upgrade to LeadFinder Pro for unlimited prospect access at ${config.proPriceLabel}/month, or come back after your allowance resets.`,
      { entitlement: r.entitlement, upgradeUrl: r.entitlement.upgradeUrl, resetsAt: r.entitlement.resetsAt });
  }
  return c.json({ status: r.status, entitlement: r.entitlement });
});

leadRoutes.post('/businesses/:id/check-website', requireUser, requirePro('Website analysis'), limit('check'), async (c) => {
  const id = idParam(c.req.param('id'));
  // Business plan perk: priority re-checks (hourly instead of daily).
  const ent = await getEntitlement(c.get('user')!);
  const window = ent.isBusiness ? '1 hour' : '1 day';
  const recent = await one(`select 1 from website_checks where business_id=$1 and checked_at > now() - interval '${window}'`, [id]);
  if (recent) return c.json({ ok: true, cached: true });
  const o = await runCheckForBusiness(id);
  return c.json({ ok: true, cached: false, status: o.status_class });
});

leadRoutes.post('/businesses/:id/pitch', requireUser, requirePro('Sales pitch generation'), limit('pitch'), async (c) => {
  const u = c.get('user')!;
  const id = idParam(c.req.param('id'));
  const input = await body(c, pitchInputSchema);
  const row = await loadBusiness(id);
  if (!row) throw notFound('Business not found.');
  const full = fullOf(row, { detailedAnalysis: true });
  const prospect = { name: row.name, categoryName: row.category_name, category: row.category_slug, city: row.city, state: row.state, opportunityDetails: full.opportunityDetails as any, suggestion: full.suggestion as any };
  let text = generatePitch(prospect, input);
  let engine = 'template';
  if (input.useAi) { const ai = await aiRewrite(text, input.tone).catch(() => null); if (ai) { text = ai; engine = 'ai'; } }
  const saved = await one<{ id: number }>(`insert into generated_pitches (user_id, business_id, kind, tone, inputs, output, engine) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [u.id, id, input.kind, input.tone, JSON.stringify(input), text, engine]);
  return c.json({ id: saved!.id, text, engine, aiAvailable: !!config.aiApiKey });
});

leadRoutes.get('/pitches', requireUser, async (c) => {
  const rows = await q(`select p.id, p.kind, p.tone, p.output, p.engine, p.created_at, b.id as business_id, b.name as business_name
    from generated_pitches p join businesses b on b.id=p.business_id where p.user_id=$1 order by p.created_at desc limit 50`, [c.get('user')!.id]);
  return c.json({ pitches: rows });
});

leadRoutes.get('/unlocks', requireUser, async (c) => {
  const u = c.get('user')!;
  const rows = await q(`select l.business_id as id, b.name, b.city, b.state, b.category_slug as category, l.unlocked_at, l.period_date
    from lead_unlocks l join businesses b on b.id=l.business_id where l.user_id=$1 order by l.unlocked_at desc limit 200`, [u.id]);
  return c.json({ unlocks: rows, entitlement: await getEntitlement(u) });
});
