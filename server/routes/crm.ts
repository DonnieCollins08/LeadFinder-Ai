import { Hono } from 'hono';
import { one, q, tx } from '../db';
import type { AppEnv } from '../env';
import { ApiError, bad, body, notFound, z } from '../lib/http';
import { limit, requirePro, requireUser } from '../lib/guards';
import { toCsv } from '../lib/csv';
import { getEntitlement } from '../services/entitlements';
import { formatPhone } from '../services/normalize';
import { OPPORTUNITY_LABELS } from '../services/scoring';

export const crmRoutes = new Hono<AppEnv>();
crmRoutes.use('/prospects/*', requireUser);
crmRoutes.use('/prospects', requireUser);
crmRoutes.use('/lists/*', requireUser);
crmRoutes.use('/lists', requireUser);

export const STATUSES = ['new', 'not_contacted', 'contacted', 'no_answer', 'follow_up', 'interested', 'meeting', 'proposal', 'closed_won', 'not_interested', 'do_not_contact'] as const;
const pid = (v: string | undefined) => { const n = Number(v); if (!Number.isSafeInteger(n) || n <= 0) throw notFound(); return n; };

async function ownProspect(userId: string, id: number) {
  const p = await one<any>(`select * from saved_prospects where id=$1 and user_id=$2`, [id, userId]);
  if (!p) throw notFound('Prospect not found.');
  return p;
}

const PROSPECT_SELECT = `select sp.id, sp.business_id, sp.status, sp.tags, sp.estimated_value_cents, sp.follow_up_at, sp.do_not_contact, sp.position, sp.created_at, sp.updated_at,
  b.name, b.category_slug as category, b.city, b.state, b.phone, b.email, b.website, b.address_line, b.postcode, b.lat, b.lon, s.score, s.website_status, s.opportunity_codes,
  (select count(*) from prospect_notes n where n.saved_prospect_id=sp.id)::int as note_count,
  (select max(occurred_at) from contact_history h where h.saved_prospect_id=sp.id) as last_contacted_at,
  coalesce((select array_agg(lm.list_id) from list_memberships lm where lm.saved_prospect_id=sp.id), '{}') as list_ids
  from saved_prospects sp join businesses b on b.id=sp.business_id left join opportunity_scores s on s.business_id=b.id`;

crmRoutes.get('/prospects', async (c) => {
  const u = c.get('user')!;
  const status = c.req.query('status'); const list = c.req.query('list'); const tag = c.req.query('tag'); const sort = c.req.query('sort');
  const where = ['sp.user_id=$1']; const args: unknown[] = [u.id];
  if (status && (STATUSES as readonly string[]).includes(status)) { args.push(status); where.push(`sp.status=$${args.length}`); }
  if (list && /^\d+$/.test(list)) { args.push(Number(list)); where.push(`exists (select 1 from list_memberships lm join prospect_lists pl on pl.id=lm.list_id where lm.saved_prospect_id=sp.id and pl.user_id=$1 and lm.list_id=$${args.length})`); }
  if (tag) { args.push(tag.slice(0, 40)); where.push(`$${args.length} = any(sp.tags)`); }
  if (c.req.query('due') === '1') where.push(`sp.follow_up_at is not null and sp.follow_up_at <= current_date + 7`);
  const order = sort === 'follow_up' ? 'sp.follow_up_at asc nulls last' : sort === 'score' ? 's.score desc nulls last' : sort === 'name' ? 'b.name' : sort === 'value' ? 'sp.estimated_value_cents desc nulls last' : 'sp.updated_at desc';
  const rows = await q(`${PROSPECT_SELECT} where ${where.join(' and ')} order by ${order}, sp.id limit 1000`, args);
  return c.json({ prospects: rows.map((r: any) => ({ ...r, phoneDisplay: formatPhone(r.phone) })) });
});

crmRoutes.post('/prospects', limit('write'), async (c) => {
  const u = c.get('user')!;
  const b = await body(c, z.object({ businessId: z.number().int().positive(), listId: z.number().int().positive().optional() }));
  const ent = await getEntitlement(u);
  if (!ent.isPro && !(await one(`select 1 from lead_unlocks where user_id=$1 and business_id=$2`, [u.id, b.businessId])))
    throw new ApiError(403, 'unlock_required', 'Unlock this lead first to save it. Free plan includes 3 leads per day; Pro saves unlimited prospects.', { upgradeUrl: ent.upgradeUrl, entitlement: ent });
  if (!(await one(`select 1 from businesses where id=$1 and removed_at is null`, [b.businessId]))) throw notFound('Business not found.');
  const existing = await one<{ id: number }>(`select id from saved_prospects where user_id=$1 and business_id=$2`, [u.id, b.businessId]);
  const row = existing || await one<{ id: number }>(`insert into saved_prospects (user_id, business_id) values ($1,$2) returning id`, [u.id, b.businessId]);
  if (!existing) await q(`insert into pipeline_events (user_id, saved_prospect_id, to_status) values ($1,$2,'new')`, [u.id, row!.id]);
  if (b.listId) {
    if (!(await one(`select 1 from prospect_lists where id=$1 and user_id=$2`, [b.listId, u.id]))) throw notFound('List not found.');
    await q(`insert into list_memberships (list_id, saved_prospect_id) values ($1,$2) on conflict do nothing`, [b.listId, row!.id]);
  }
  return c.json({ id: row!.id, duplicate: !!existing, message: existing ? 'Already in your saved prospects.' : 'Saved.' });
});

crmRoutes.get('/prospects/:id', async (c) => {
  const u = c.get('user')!;
  const id = pid(c.req.param('id'));
  await ownProspect(u.id, id);
  const p = await one(`${PROSPECT_SELECT} where sp.id=$1 and sp.user_id=$2`, [id, u.id]);
  const notes = await q(`select id, body, created_at, updated_at from prospect_notes where saved_prospect_id=$1 and user_id=$2 order by created_at desc`, [id, u.id]);
  const history = await q(`select id, channel, outcome, note, occurred_at from contact_history where saved_prospect_id=$1 and user_id=$2 order by occurred_at desc`, [id, u.id]);
  const events = await q(`select from_status, to_status, created_at from pipeline_events where saved_prospect_id=$1 and user_id=$2 order by created_at desc limit 50`, [id, u.id]);
  const reminders = await q(`select id, due_on, note, done_at from follow_up_reminders where saved_prospect_id=$1 and user_id=$2 order by due_on`, [id, u.id]);
  return c.json({ prospect: p, notes, history, events, reminders });
});

crmRoutes.patch('/prospects/:id', limit('write'), async (c) => {
  const u = c.get('user')!;
  const id = pid(c.req.param('id'));
  const b = await body(c, z.object({
    status: z.enum(STATUSES).optional(), tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    estimatedValue: z.number().min(0).max(10_000_000).nullable().optional(), followUpAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    doNotContact: z.boolean().optional(), position: z.number().int().min(0).max(100000).optional(),
  }));
  const p = await ownProspect(u.id, id);
  await tx(async (db) => {
    let status = b.status ?? p.status;
    let dnc = b.doNotContact ?? p.do_not_contact;
    if (b.status === 'do_not_contact') dnc = true;
    if (b.doNotContact === false && status === 'do_not_contact') status = 'not_contacted';
    if (dnc && b.status && b.status !== 'do_not_contact' && b.doNotContact !== false) throw bad('This prospect is flagged Do Not Contact. Clear the flag first.');
    if (dnc) status = 'do_not_contact';
    await db.query(`update saved_prospects set status=$3, tags=coalesce($4, tags), estimated_value_cents=case when $5::boolean then $6 else estimated_value_cents end,
      follow_up_at=case when $7::boolean then $8::date else follow_up_at end, do_not_contact=$9, position=coalesce($10, position), updated_at=now() where id=$1 and user_id=$2`,
      [id, u.id, status, b.tags ?? null, b.estimatedValue !== undefined, b.estimatedValue == null ? null : Math.round(b.estimatedValue * 100), b.followUpAt !== undefined, b.followUpAt ?? null, dnc, b.position ?? null]);
    if (status !== p.status) await db.query(`insert into pipeline_events (user_id, saved_prospect_id, from_status, to_status) values ($1,$2,$3,$4)`, [u.id, id, p.status, status]);
    if (b.followUpAt) await db.query(`insert into follow_up_reminders (user_id, saved_prospect_id, due_on) values ($1,$2,$3)`, [u.id, id, b.followUpAt]);
  });
  return c.json({ ok: true });
});

crmRoutes.delete('/prospects/:id', limit('write'), async (c) => {
  const u = c.get('user')!;
  const id = pid(c.req.param('id'));
  const p = await ownProspect(u.id, id);
  if (p.do_not_contact) throw bad('Do-not-contact prospects are kept so the flag persists. Clear the flag before removing.');
  await q(`delete from saved_prospects where id=$1 and user_id=$2`, [id, u.id]);
  return c.json({ ok: true });
});

crmRoutes.post('/prospects/:id/notes', limit('write'), async (c) => {
  const u = c.get('user')!; const id = pid(c.req.param('id'));
  const b = await body(c, z.object({ body: z.string().trim().min(1).max(10000) }));
  await ownProspect(u.id, id);
  const n = await one(`insert into prospect_notes (user_id, saved_prospect_id, body) values ($1,$2,$3) returning id, body, created_at`, [u.id, id, b.body]);
  await q(`update saved_prospects set updated_at=now() where id=$1`, [id]);
  return c.json({ note: n });
});
crmRoutes.patch('/prospects/:id/notes/:noteId', limit('write'), async (c) => {
  const u = c.get('user')!; const id = pid(c.req.param('id')); const nid = pid(c.req.param('noteId'));
  const b = await body(c, z.object({ body: z.string().trim().min(1).max(10000) }));
  const r = await one(`update prospect_notes set body=$4, updated_at=now() where id=$1 and saved_prospect_id=$2 and user_id=$3 returning id`, [nid, id, u.id, b.body]);
  if (!r) throw notFound('Note not found.');
  return c.json({ ok: true });
});
crmRoutes.delete('/prospects/:id/notes/:noteId', limit('write'), async (c) => {
  const u = c.get('user')!;
  await q(`delete from prospect_notes where id=$1 and saved_prospect_id=$2 and user_id=$3`, [pid(c.req.param('noteId')), pid(c.req.param('id')), u.id]);
  return c.json({ ok: true });
});

crmRoutes.post('/prospects/:id/contacts', limit('write'), async (c) => {
  const u = c.get('user')!; const id = pid(c.req.param('id'));
  const b = await body(c, z.object({ channel: z.enum(['call', 'email', 'visit', 'message', 'voicemail', 'meeting', 'other']), outcome: z.string().trim().max(120).optional(), note: z.string().trim().max(2000).optional(), markContacted: z.boolean().optional() }));
  const p = await ownProspect(u.id, id);
  if (p.do_not_contact) throw bad('This prospect is flagged Do Not Contact.');
  await q(`insert into contact_history (user_id, saved_prospect_id, channel, outcome, note) values ($1,$2,$3,$4,$5)`, [u.id, id, b.channel, b.outcome ?? null, b.note ?? null]);
  if (b.markContacted !== false && ['new', 'not_contacted'].includes(p.status)) {
    await q(`update saved_prospects set status='contacted', updated_at=now() where id=$1`, [id]);
    await q(`insert into pipeline_events (user_id, saved_prospect_id, from_status, to_status) values ($1,$2,$3,'contacted')`, [u.id, id, p.status]);
  }
  return c.json({ ok: true });
});

crmRoutes.patch('/prospects/:id/reminders/:rid', limit('write'), async (c) => {
  const u = c.get('user')!;
  const b = await body(c, z.object({ done: z.boolean() }));
  await q(`update follow_up_reminders set done_at = case when $4 then now() else null end where id=$1 and saved_prospect_id=$2 and user_id=$3`, [pid(c.req.param('rid')), pid(c.req.param('id')), u.id, b.done]);
  return c.json({ ok: true });
});

// Lists
crmRoutes.get('/lists', async (c) => {
  const rows = await q(`select l.id, l.name, l.description, l.created_at, count(m.saved_prospect_id)::int as count from prospect_lists l
    left join list_memberships m on m.list_id=l.id where l.user_id=$1 group by l.id order by l.name`, [c.get('user')!.id]);
  return c.json({ lists: rows });
});
crmRoutes.post('/lists', limit('write'), async (c) => {
  const u = c.get('user')!;
  const b = await body(c, z.object({ name: z.string().trim().min(1).max(120), description: z.string().trim().max(500).optional() }));
  const r = await one(`insert into prospect_lists (user_id, name, description) values ($1,$2,$3) on conflict (user_id, name) do nothing returning id, name`, [u.id, b.name, b.description ?? null]);
  if (!r) throw bad('You already have a list with that name.');
  return c.json({ list: r });
});
crmRoutes.patch('/lists/:id', limit('write'), async (c) => {
  const b = await body(c, z.object({ name: z.string().trim().min(1).max(120).optional(), description: z.string().trim().max(500).optional() }));
  const r = await one(`update prospect_lists set name=coalesce($3,name), description=coalesce($4,description) where id=$1 and user_id=$2 returning id`, [pid(c.req.param('id')), c.get('user')!.id, b.name ?? null, b.description ?? null]);
  if (!r) throw notFound('List not found.');
  return c.json({ ok: true });
});
crmRoutes.delete('/lists/:id', limit('write'), async (c) => {
  await q(`delete from prospect_lists where id=$1 and user_id=$2`, [pid(c.req.param('id')), c.get('user')!.id]);
  return c.json({ ok: true });
});
crmRoutes.post('/lists/:id/members', limit('write'), async (c) => {
  const u = c.get('user')!; const lid = pid(c.req.param('id'));
  const b = await body(c, z.object({ prospectId: z.number().int().positive(), remove: z.boolean().optional() }));
  if (!(await one(`select 1 from prospect_lists where id=$1 and user_id=$2`, [lid, u.id]))) throw notFound('List not found.');
  await ownProspect(u.id, b.prospectId);
  if (b.remove) await q(`delete from list_memberships where list_id=$1 and saved_prospect_id=$2`, [lid, b.prospectId]);
  else await q(`insert into list_memberships (list_id, saved_prospect_id) values ($1,$2) on conflict do nothing`, [lid, b.prospectId]);
  return c.json({ ok: true });
});

// Search history (Pro)
crmRoutes.get('/search-history', requireUser, requirePro('Search history'), async (c) => {
  const rows = await q(`select id, params, result_count, duration_ms, created_at from search_history where user_id=$1 order by created_at desc limit 200`, [c.get('user')!.id]);
  return c.json({ history: rows });
});
crmRoutes.delete('/search-history', requireUser, async (c) => {
  await q(`delete from search_history where user_id=$1`, [c.get('user')!.id]);
  return c.json({ ok: true });
});

// Exports (Pro)
crmRoutes.post('/exports', requireUser, requirePro('CSV export'), limit('export'), async (c) => {
  const u = c.get('user')!;
  const b = await body(c, z.object({ scope: z.enum(['saved', 'list', 'selection']), listId: z.number().int().positive().optional(), businessIds: z.array(z.number().int().positive()).max(5000).optional(), status: z.enum(STATUSES).optional() }));
  let rows: any[];
  const cols = `b.name, c.name as category, b.address_line, b.city, b.state, b.postcode, b.phone, b.email, b.website, b.social, s.website_status, s.score, s.confidence, s.opportunity_codes, b.source_url, greatest(b.source_timestamp, b.last_verified_at) as last_verified`;
  const base = `from businesses b left join industry_categories c on c.slug=b.category_slug left join opportunity_scores s on s.business_id=b.id`;
  if (b.scope === 'selection') {
    if (!b.businessIds?.length) throw bad('Select at least one business.');
    rows = await q(`select ${cols}, null::text as status, null::int as estimated_value_cents, null::date as follow_up_at, false as do_not_contact ${base} where b.id = any($1::bigint[]) and b.removed_at is null order by b.name`, [b.businessIds]);
  } else {
    const args: unknown[] = [u.id]; let extra = '';
    if (b.scope === 'list') { if (!b.listId) throw bad('listId required'); args.push(b.listId); extra += ` and exists (select 1 from list_memberships lm join prospect_lists pl on pl.id=lm.list_id where lm.saved_prospect_id=sp.id and pl.user_id=$1 and lm.list_id=$2)`; }
    if (b.status) { args.push(b.status); extra += ` and sp.status=$${args.length}`; }
    rows = await q(`select ${cols}, sp.status, sp.estimated_value_cents, sp.follow_up_at, sp.do_not_contact ${base} join saved_prospects sp on sp.business_id=b.id where sp.user_id=$1 ${extra} order by b.name`, args);
  }
  const headers = ['Business name', 'Industry', 'Address', 'City', 'State', 'ZIP', 'Phone', 'Email', 'Website', 'Social links', 'Website status', 'Opportunity score', 'Confidence', 'Opportunities', 'CRM status', 'Estimated value (USD)', 'Follow-up date', 'Do not contact', 'Source', 'Last verified'];
  const csv = toCsv(headers, rows.map((r) => [r.name, r.category, r.address_line || 'Unavailable', r.city, r.state, r.postcode, formatPhone(r.phone) || 'Unavailable', r.email || 'Unavailable', r.website || 'Unavailable',
    Object.values(r.social || {}).join(' '), r.website_status, r.score, r.confidence, (r.opportunity_codes || []).map((x: string) => OPPORTUNITY_LABELS[x] || x), r.status || '', r.estimated_value_cents != null ? (r.estimated_value_cents / 100).toFixed(2) : '',
    r.follow_up_at || '', r.do_not_contact ? 'YES' : '', r.source_url, r.last_verified ? new Date(r.last_verified).toISOString().slice(0, 10) : 'Unverified']));
  await q(`insert into export_history (user_id, scope, row_count, filters) values ($1,$2,$3,$4)`, [u.id, b.scope, rows.length, JSON.stringify(b)]);
  return new Response(csv + '\r\nData © OpenStreetMap contributors (ODbL 1.0)\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leadfinder-${b.scope}-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' } });
});
crmRoutes.get('/exports', requireUser, async (c) => {
  return c.json({ exports: await q(`select id, scope, row_count, created_at from export_history where user_id=$1 order by created_at desc limit 100`, [c.get('user')!.id]) });
});

// Dashboard
crmRoutes.get('/dashboard', requireUser, async (c) => {
  const u = c.get('user')!;
  const s = await one<any>(`select
      (select count(distinct business_id) from lead_unlocks where user_id=$1)::int as discovered,
      (select coalesce(sum(result_count),0) from search_history where user_id=$1)::int as results_seen,
      (select count(*) from search_history where user_id=$1)::int as searches,
      count(*)::int as saved,
      count(*) filter (where status in ('contacted','no_answer','follow_up','interested','meeting','proposal','closed_won','not_interested'))::int as contacted,
      count(*) filter (where status in ('interested','meeting','proposal'))::int as interested,
      count(*) filter (where status='closed_won')::int as closed,
      count(*) filter (where follow_up_at is not null and follow_up_at <= current_date and status not in ('closed_won','not_interested','do_not_contact'))::int as followups_due,
      coalesce(sum(estimated_value_cents) filter (where status not in ('closed_won','not_interested','do_not_contact')),0)::bigint as pipeline_cents,
      coalesce(sum(estimated_value_cents) filter (where status='closed_won'),0)::bigint as won_cents
    from saved_prospects where user_id=$1`, [u.id]);
  const recent = await q(`select id, params, result_count, created_at from search_history where user_id=$1 order by created_at desc limit 5`, [u.id]);
  const due = await q(`${PROSPECT_SELECT} where sp.user_id=$1 and sp.follow_up_at is not null and sp.follow_up_at <= current_date + 7 and sp.status not in ('closed_won','not_interested','do_not_contact') order by sp.follow_up_at limit 8`, [u.id]);
  const profile = await one<{ service_type: string | null }>(`select service_type from profiles where user_id=$1`, [u.id]);
  return c.json({ stats: s, recentSearches: recent, dueFollowUps: due, serviceType: profile?.service_type || null, entitlement: await getEntitlement(u) });
});
