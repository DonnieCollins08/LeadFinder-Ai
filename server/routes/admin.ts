import { Hono } from 'hono';
import { config, billingMode } from '../config';
import { one, pool, q } from '../db';
import type { AppEnv } from '../env';
import { bad, body, notFound, z } from '../lib/http';
import { requireAdmin } from '../lib/guards';
import { normalizeRecord, normalizePhone, normalizeEmail, normalizeUrl } from '../services/normalize';
import { runImport, type ImportItem } from '../services/importer';
import { rescoreBusinesses } from '../services/rescore';
import { runCheckForBusiness } from '../services/website-check';

export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use('*', requireAdmin);
const audit = (actor: string, action: string, target: string | null, details: unknown = {}) =>
  q(`insert into audit_logs (actor_user_id, action, target, details) values ($1,$2,$3,$4)`, [actor, action, target, JSON.stringify(details)]);

adminRoutes.get('/overview', async (c) => {
  const s = await one<any>(`select
    (select count(*) from users where deleted_at is null)::int users,
    (select count(*) from users where created_at > now() - interval '7 days' and deleted_at is null)::int users_7d,
    (select count(distinct user_id) from subscriptions where status in ('active','trialing'))::int pro_active,
    (select count(distinct user_id) from subscriptions where status in ('active','trialing') and plan='business')::int business_active,
    (select coalesce(sum(case when plan='business' then 2999 else 1999 end),0) from subscriptions where status in ('active','trialing'))::bigint mrr_cents,
    (select count(*) from subscriptions where status='past_due')::int past_due,
    (select count(*) from subscriptions where cancel_at_period_end and status='active')::int canceling,
    (select coalesce(sum(amount_cents),0) from payments where status='paid' and paid_at > now() - interval '30 days')::bigint revenue_30d_cents,
    (select coalesce(sum(amount_cents),0) from payments where status='paid')::bigint revenue_total_cents,
    (select count(*) from businesses where is_active and duplicate_of is null and removed_at is null)::int businesses,
    (select count(*) from search_history where created_at > now() - interval '24 hours')::int searches_24h,
    (select count(*) from lead_unlocks where unlocked_at > now() - interval '24 hours' and plan='free')::int free_unlocks_24h,
    (select count(*) from system_errors where created_at > now() - interval '24 hours')::int errors_24h,
    (select count(*) from abuse_events where created_at > now() - interval '24 hours')::int abuse_24h,
    (select count(*) from correction_requests where status='open')::int open_requests`);
  return c.json({ stats: s, billingMode: billingMode(), mrrCents: Number(s.mrr_cents) });
});

adminRoutes.get('/users', async (c) => {
  const search = c.req.query('q') || '';
  const rows = await q(`select u.id, u.email, u.role, u.timezone, u.created_at, u.email_verified_at, u.deleted_at,
      (select status from subscriptions s where s.user_id=u.id order by updated_at desc limit 1) as sub_status,
      (select count(*) from lead_unlocks l where l.user_id=u.id)::int as unlocks,
      (select count(*) from search_history h where h.user_id=u.id)::int as searches,
      (select max(last_seen_at) from sessions s where s.user_id=u.id) as last_seen
    from users u where ($1 = '' or u.email ilike '%' || $1 || '%') order by u.created_at desc limit 200`, [search.slice(0, 100)]);
  return c.json({ users: rows });
});
adminRoutes.patch('/users/:id', async (c) => {
  const b = await body(c, z.object({ role: z.enum(['user', 'admin']).optional(), signOut: z.boolean().optional() }));
  const id = c.req.param('id');
  if (!(await one(`select 1 from users where id=$1`, [id]).catch(() => null))) throw notFound('User not found.');
  if (b.role) await q(`update users set role=$2 where id=$1`, [id, b.role]);
  if (b.signOut) await q(`delete from sessions where user_id=$1`, [id]);
  await audit(c.get('user')!.id, 'admin.user.update', id, b);
  return c.json({ ok: true });
});

adminRoutes.get('/subscriptions', async (c) => {
  const byStatus = await q(`select plan, status, provider, count(*)::int n from subscriptions group by plan, status, provider order by n desc`);
  const recent = await q(`select s.status, s.provider, s.current_period_end, s.cancel_at_period_end, s.created_at, u.email from subscriptions s join users u on u.id=s.user_id order by s.updated_at desc limit 50`);
  const revenue = await q(`select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, sum(amount_cents)::bigint cents, count(*)::int payments from payments where status='paid' group by 1 order by 1 desc limit 12`);
  const failed = await q(`select p.provider_invoice_id, p.amount_cents, p.created_at, u.email from payments p join users u on u.id=p.user_id where p.status='failed' order by p.created_at desc limit 20`);
  return c.json({ byStatus, recent, revenue, failed });
});

adminRoutes.get('/conversion', async (c) => {
  const funnel = await one<any>(`select
    (select count(*) from users where deleted_at is null)::int registered,
    (select count(distinct user_id) from lead_unlocks where plan='free')::int used_free_lead,
    (select count(distinct user_id) from lead_usage_periods where unlocked_count >= $1)::int hit_limit,
    (select count(distinct user_id) from upgrade_clicks where user_id is not null)::int clicked_upgrade,
    (select count(distinct user_id) from checkout_sessions)::int started_checkout,
    (select count(distinct user_id) from subscriptions where status in ('active','trialing','past_due','canceled'))::int subscribed`, [config.freeDailyLeads]);
  const daily = await q(`select period_date::text as day, count(*)::int users, sum(unlocked_count)::int unlocks, count(*) filter (where unlocked_count >= $1)::int at_limit
    from lead_usage_periods where period_date > current_date - 30 group by 1 order by 1 desc`, [config.freeDailyLeads]);
  const clicks = await q(`select source, count(*)::int n from upgrade_clicks where created_at > now() - interval '30 days' group by 1 order by 2 desc`);
  const denied = await q(`select action, reason, count(*)::int n from entitlement_checks where not allowed and created_at > now() - interval '30 days' group by 1,2 order by 3 desc`);
  return c.json({ funnel, daily, clicks, denied });
});

adminRoutes.get('/data', async (c) => {
  const sources = await q(`select d.*, (select count(*) from businesses b where b.source_id=d.id and b.is_active)::int records from data_sources d order by d.id`);
  const jobs = await q(`select j.*, d.key as source_key from import_jobs j join data_sources d on d.id=j.source_id order by j.started_at desc limit 50`);
  const quality = await q(`select b.state, count(*)::int total,
      round(100.0 * count(*) filter (where phone is not null) / nullif(count(*),0), 1) pct_phone,
      round(100.0 * count(*) filter (where website is not null) / nullif(count(*),0), 1) pct_website,
      round(100.0 * count(*) filter (where email is not null) / nullif(count(*),0), 1) pct_email,
      round(100.0 * count(*) filter (where address_line is not null) / nullif(count(*),0), 1) pct_address,
      count(*) filter (where possibly_outdated)::int outdated, count(*) filter (where conflict_flags <> '{}')::int conflicts,
      (select count(*) from businesses d where d.state=b.state and d.duplicate_of is not null)::int duplicates,
      (select count(distinct w.business_id) from website_checks w join businesses x on x.id=w.business_id where x.state=b.state)::int websites_checked
    from businesses b where b.is_active and b.duplicate_of is null and b.removed_at is null group by b.state order by b.state`);
  const categories = await q(`select category_slug, count(*)::int n from businesses where is_active and duplicate_of is null group by 1 order by 2 desc`);
  return c.json({ sources, jobs, quality, categories });
});
adminRoutes.patch('/data-sources/:id', async (c) => {
  const b = await body(c, z.object({ enabled: z.boolean() }));
  await q(`update data_sources set enabled=$2 where id=$1`, [Number(c.req.param('id')), b.enabled]);
  await audit(c.get('user')!.id, 'admin.source.toggle', c.req.param('id'), b);
  return c.json({ ok: true });
});

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

adminRoutes.post('/imports/upload', async (c) => {
  const b = await body(c, z.object({
    csv: z.string().max(20_000_000), sourceName: z.string().trim().min(2).max(120), license: z.string().trim().min(2).max(80), licenseUrl: z.string().url().max(500).optional(),
    attribution: z.string().trim().min(2).max(300), commercialUseConfirmed: z.literal(true, { message: 'Confirm the license permits commercial use' }),
  }));
  const rows = parseCsv(b.csv);
  if (rows.length < 2) throw bad('CSV needs a header row and at least one data row.');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const need = ['name', 'lat', 'lon', 'state'];
  const missing = need.filter((n) => !header.includes(n));
  if (missing.length) throw bad(`Missing required columns: ${missing.join(', ')}. Optional: category, address, city, postcode, phone, email, website, source_url, source_id.`);
  const key = `upload_${b.sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`;
  await q(`insert into data_sources (key, name, license, license_url, attribution, commercial_use, notes) values ($1,$2,$3,$4,$5,true,'Administrator upload')
    on conflict (key) do update set license=excluded.license, license_url=excluded.license_url, attribution=excluded.attribution`, [key, b.sourceName, b.license, b.licenseUrl ?? null, b.attribution]);
  const idx = (n: string) => header.indexOf(n);
  const errors: string[] = [];
  const items: ImportItem[] = rows.slice(1).map((r, i) => {
    const g = (n: string) => (idx(n) >= 0 ? (r[idx(n)] || '').trim() : '');
    const lat = Number(g('lat')), lon = Number(g('lon'));
    const state = g('state').toUpperCase();
    if (!g('name') || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !/^[A-Z]{2}$/.test(state)) { if (errors.length < 20) errors.push(`Row ${i + 2}: invalid name/lat/lon/state`); return { type: 'skip' }; }
    if (g('phone') && !normalizePhone(g('phone')) && errors.length < 20) errors.push(`Row ${i + 2}: phone not a valid US number (kept as raw contact, not shown)`);
    if (g('email') && !normalizeEmail(g('email')) && errors.length < 20) errors.push(`Row ${i + 2}: invalid email ignored`);
    if (g('website') && !normalizeUrl(g('website')) && errors.length < 20) errors.push(`Row ${i + 2}: invalid website ignored`);
    const cat = g('category').toLowerCase();
    const tags: Record<string, string> = { name: g('name') };
    if (cat) tags.shop = cat;
    const street = g('address');
    if (street) tags['addr:street'] = street;
    if (g('city')) tags['addr:city'] = g('city');
    if (g('postcode')) tags['addr:postcode'] = g('postcode');
    for (const k of ['phone', 'email', 'website']) if (g(k)) tags[k] = g(k);
    const n = normalizeRecord({ source_ref: `${key}:${g('source_id') || i + 2}`, source_url: g('source_url') || null, lat, lon, state, tags, version: null, timestamp: new Date().toISOString() });
    return n ? { type: 'business', row: n } : { type: 'skip' };
  });
  const r = await runImport(pool as any, { sourceKey: key, region: [...new Set(items.filter((x) => x.type === 'business').map((x: any) => x.row.state))].join(',') || 'NA', fileName: `${key}.csv`, manifest: { uploadedBy: c.get('user')!.email, license: b.license }, deactivateMissing: false }, items);
  await audit(c.get('user')!.id, 'admin.import.upload', String(r.jobId), { source: key, stats: r.stats });
  return c.json({ jobId: r.jobId, stats: r.stats, warnings: errors });
});

adminRoutes.post('/rescore', async (c) => {
  const n = await rescoreBusinesses(pool as any, null);
  await audit(c.get('user')!.id, 'admin.rescore', null, { n });
  return c.json({ rescored: n });
});

adminRoutes.get('/performance', async (c) => {
  const search = await one(`select count(*)::int n, round(avg(duration_ms))::int avg_ms, percentile_cont(0.95) within group (order by duration_ms)::int p95_ms, max(duration_ms) max_ms
    from search_history where created_at > now() - interval '24 hours'`);
  const routes = await q(`select route, count(*)::int n, round(avg(duration_ms))::int avg_ms, percentile_cont(0.95) within group (order by duration_ms)::int p95_ms,
      count(*) filter (where status >= 500)::int errors from request_metrics where created_at > now() - interval '24 hours' group by route order by n desc limit 30`);
  const db = await one(`select pg_size_pretty(pg_database_size(current_database())) as size, pg_database_size(current_database())::bigint as bytes`);
  const tables = await q(`select relname as table, pg_size_pretty(pg_total_relation_size(relid)) size, n_live_tup::bigint as rows from pg_stat_user_tables order by pg_total_relation_size(relid) desc limit 12`);
  return c.json({ search, routes, db, tables, process: { rssMb: Math.round(process.memoryUsage().rss / 1048576), uptimeSec: Math.round(process.uptime()) } });
});

adminRoutes.get('/errors', async (c) => c.json({ errors: await q(`select id, route, message, created_at from system_errors order by created_at desc limit 100`) }));
adminRoutes.get('/abuse', async (c) => {
  const events = await q(`select a.id, a.kind, a.ip_hash, a.details, a.created_at, u.email from abuse_events a left join users u on u.id=a.user_id order by a.created_at desc limit 100`);
  const summary = await q(`select kind, count(*)::int n from abuse_events where created_at > now() - interval '7 days' group by 1 order by 2 desc`);
  return c.json({ events, summary });
});
adminRoutes.get('/audit', async (c) => c.json({ logs: await q(`select a.action, a.target, a.details, a.created_at, u.email from audit_logs a left join users u on u.id=a.actor_user_id order by a.created_at desc limit 100`) }));

adminRoutes.get('/businesses', async (c) => {
  const s = (c.req.query('q') || '').slice(0, 100);
  const id = Number(s);
  const rows = await q(`select b.id, b.name, b.city, b.state, b.phone, b.email, b.website, b.category_slug, b.is_active, b.removed_at, b.admin_locked_fields, b.source_ref, b.conflict_flags
    from businesses b where ($1 = '' or b.name ilike '%' || $1 || '%' or b.id = $2) order by b.name limit 50`, [s, Number.isSafeInteger(id) ? id : -1]);
  return c.json({ businesses: rows });
});
adminRoutes.patch('/businesses/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await body(c, z.object({
    name: z.string().trim().min(1).max(200).optional(), category_slug: z.string().max(40).optional(), address_line: z.string().max(200).nullable().optional(),
    city: z.string().max(100).nullable().optional(), postcode: z.string().regex(/^\d{5}$/).nullable().optional(), phone: z.string().max(40).nullable().optional(),
    email: z.string().max(254).nullable().optional(), website: z.string().max(500).nullable().optional(), remove: z.boolean().optional(), reason: z.string().max(500).optional(),
  }));
  const cur = await one<any>(`select * from businesses where id=$1`, [id]);
  if (!cur) throw notFound('Business not found.');
  if (b.remove !== undefined) {
    await q(`update businesses set removed_at = case when $2 then now() else null end where id=$1`, [id, b.remove]);
  }
  const fields: Record<string, unknown> = {};
  if (b.name !== undefined) fields.name = b.name;
  if (b.category_slug !== undefined) fields.category_slug = b.category_slug;
  if (b.address_line !== undefined) fields.address_line = b.address_line;
  if (b.city !== undefined) fields.city = b.city;
  if (b.postcode !== undefined) fields.postcode = b.postcode;
  if (b.phone !== undefined) { const p = b.phone ? normalizePhone(b.phone) : null; if (b.phone && !p) throw bad('Phone is not a valid US number.'); fields.phone = p; }
  if (b.email !== undefined) { const e = b.email ? normalizeEmail(b.email) : null; if (b.email && !e) throw bad('Invalid email.'); fields.email = e; }
  if (b.website !== undefined) { const w = b.website ? normalizeUrl(b.website) : null; if (b.website && !w) throw bad('Invalid website URL.'); fields.website = w; }
  const keys = Object.keys(fields);
  if (keys.length) {
    const sets = keys.map((k, i) => `${k}=$${i + 2}`).join(', ');
    await q(`update businesses set ${sets}, admin_locked_fields = (select array(select distinct unnest(admin_locked_fields || $${keys.length + 2}::text[]))), last_verified_at=now() where id=$1`, [id, ...keys.map((k) => fields[k]), keys]);
    await rescoreBusinesses(pool as any, [id]);
  }
  await audit(c.get('user')!.id, 'admin.business.correct', String(id), { before: Object.fromEntries(keys.map((k) => [k, cur[k]])), after: fields, remove: b.remove, reason: b.reason });
  return c.json({ ok: true });
});
adminRoutes.post('/businesses/:id/check', async (c) => {
  const o = await runCheckForBusiness(Number(c.req.param('id')));
  return c.json({ ok: true, outcome: o });
});

adminRoutes.get('/requests', async (c) => {
  const corrections = await q(`select r.*, b.name as business_name from correction_requests r left join businesses b on b.id=r.business_id order by r.created_at desc limit 100`);
  const support = await q(`select id, email, topic, message, priority, created_at from support_messages order by priority desc, created_at desc limit 100`);
  return c.json({ corrections, support });
});
adminRoutes.patch('/requests/:id', async (c) => {
  const b = await body(c, z.object({ status: z.enum(['open', 'resolved', 'rejected']) }));
  await q(`update correction_requests set status=$2, resolved_at = case when $2 = 'open' then null else now() end where id=$1`, [Number(c.req.param('id')), b.status]);
  await audit(c.get('user')!.id, 'admin.request.update', c.req.param('id'), b);
  return c.json({ ok: true });
});
