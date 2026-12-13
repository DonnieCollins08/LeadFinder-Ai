import { z } from 'zod';
import { one, q } from '../db';
import { config } from '../config';
import { formatPhone } from './normalize';
import { OPPORTUNITY_LABELS, primaryServiceSuggestion, SERVICES } from './scoring';

const list = z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean)));
const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

export const searchSchema = z.object({
  keyword: z.string().trim().max(80).optional(),
  category: list,
  service: z.string().max(40).optional(),
  location: z.string().trim().max(120).optional(),
  state: z.string().trim().max(2).optional(),
  city: z.string().trim().max(80).optional(),
  zip: z.string().trim().regex(/^\d{5}$/).optional().or(z.literal('').transform(() => undefined)),
  lat: num(-90, 90),
  lon: num(-180, 180),
  radius: num(1, 250),
  websiteStatus: list,
  contact: list,          // phone, email, website, social
  opportunity: list,
  minScore: num(0, 100),
  freshnessDays: num(1, 3650),
  sort: z.enum(['score', 'distance', 'name', 'freshness']).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
  pageSize: z.coerce.number().int().min(5).max(50).optional(),
});
export type SearchParams = z.infer<typeof searchSchema>;

export const STATE_CODES = new Set(['AK', 'AL', 'AR', 'AZ', 'CA', 'CO', 'CT', 'DC', 'DE', 'FL', 'GA', 'HI', 'IA', 'ID', 'IL', 'IN', 'KS', 'KY', 'LA', 'MA', 'MD', 'ME', 'MI', 'MN', 'MO', 'MS', 'MT', 'NC', 'ND', 'NE', 'NH', 'NJ', 'NM', 'NV', 'NY', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VA', 'VT', 'WA', 'WI', 'WV', 'WY']);
const STATE_NAMES: Record<string, string> = { 'alabama': 'AL', 'alaska': 'AK', 'arizona': 'AZ', 'arkansas': 'AR', 'california': 'CA', 'colorado': 'CO', 'connecticut': 'CT', 'delaware': 'DE', 'district of columbia': 'DC', 'washington dc': 'DC', 'washington d.c.': 'DC', 'florida': 'FL', 'georgia': 'GA', 'hawaii': 'HI', 'idaho': 'ID', 'illinois': 'IL', 'indiana': 'IN', 'iowa': 'IA', 'kansas': 'KS', 'kentucky': 'KY', 'louisiana': 'LA', 'maine': 'ME', 'maryland': 'MD', 'massachusetts': 'MA', 'michigan': 'MI', 'minnesota': 'MN', 'mississippi': 'MS', 'missouri': 'MO', 'montana': 'MT', 'nebraska': 'NE', 'nevada': 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', 'ohio': 'OH', 'oklahoma': 'OK', 'oregon': 'OR', 'pennsylvania': 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', 'tennessee': 'TN', 'texas': 'TX', 'utah': 'UT', 'vermont': 'VT', 'virginia': 'VA', 'washington': 'WA', 'west virginia': 'WV', 'wisconsin': 'WI', 'wyoming': 'WY' };
function stateCode(s: string): string | undefined { const t = s.trim().toLowerCase().replace(/\.$/, ''); if (STATE_NAMES[t]) return STATE_NAMES[t]; const u = t.toUpperCase(); return STATE_CODES.has(u) ? u : undefined; }

export type Center = { lat: number; lon: number; label: string; kind: 'place' | 'zip' | 'coords' };

/** Resolve free-text locations using our own gazetteer (OSM places + postcode centroids). */
export async function resolveLocation(p: SearchParams): Promise<{ center: Center | null; error?: string; state?: string; city?: string }> {
  if (p.lat !== undefined && p.lon !== undefined) return { center: { lat: p.lat, lon: p.lon, label: 'Selected point', kind: 'coords' } };
  const zip = p.zip || p.location?.match(/\b(\d{5})\b/)?.[1];
  if (zip) {
    const z = await one<any>(`select avg(lat) lat, avg(lon) lon, count(*) n, min(state) state from businesses where postcode=$1 and is_active`, [zip]);
    if (z?.n > 0) return { center: { lat: z.lat, lon: z.lon, label: `ZIP ${zip}`, kind: 'zip' }, state: z.state };
    // Unknown ZIP: fall back to the city/state in the same text ("Detroit, MI 48201"), if any.
    const rest = p.location?.replace(zip, '').replace(/[\s,]+$/, '').trim();
    if (!rest) return { center: null, error: `ZIP code ${zip} has no imported businesses yet. Try the city name instead.` };
    p = { ...p, zip: undefined, location: rest };
  }
  let city = p.city, state = p.state?.toUpperCase();
  if (p.location) {
    const parts = p.location.split(',').map((s) => s.trim()).filter(Boolean);
    const last = parts.length > 1 ? stateCode(parts[parts.length - 1].replace(/\s+\d{5}$/, '')) : undefined;
    // Also accept "Austin TX" without a comma.
    const tail = !last ? p.location.match(/^(.*\S)\s+([A-Za-z]{2})$/) : null;
    if (last) { state = last; city = parts.slice(0, -1).join(', '); }
    else if (tail && stateCode(tail[2])) { state = stateCode(tail[2]); city = tail[1]; }
    else if (stateCode(p.location)) { state = stateCode(p.location); city = undefined; }
    else city = p.location;
  }
  if (!city) return { center: null, state };
  const place = await one<any>(
    `select name, state, lat, lon from places where lower(name)=lower($1) and ($2::text is null or state=$2)
     order by case place_type when 'city' then 0 when 'town' then 1 when 'village' then 2 when 'suburb' then 3 else 4 end, population desc nulls last limit 1`,
    [city, state || null]);
  if (place) return { center: { lat: place.lat, lon: place.lon, label: `${place.name}, ${place.state}`, kind: 'place' }, state: place.state, city: place.name };
  const covered = await one<{ n: number }>(`select count(distinct state)::int n from businesses where is_active`);
  return { center: null, state, city, error: state && !(await one(`select 1 from businesses where state=$1 and is_active limit 1`, [state]))
    ? `${state} hasn't been imported yet. We currently cover ${covered?.n || 0} state${covered?.n === 1 ? '' : 's'}.`
    : `We couldn't find "${p.location || city}". Try "City, ST" (for example "Austin, TX") or a 5-digit ZIP code.` };
}

type Row = Record<string, any>;

export async function searchBusinesses(p: SearchParams, opts: { matchNames?: boolean } = {}) {
  const t0 = Date.now();
  const where: string[] = ['b.is_active', 'b.removed_at is null', 'b.duplicate_of is null'];
  const args: unknown[] = [];
  const arg = (v: unknown) => { args.push(v); return `$${args.length}`; };
  const loc = await resolveLocation(p);
  if (loc.error && !loc.center && (p.location || p.zip)) return { results: [], total: 0, center: null, notice: loc.error, suggestions: [], durationMs: Date.now() - t0 };
  const radiusMiles = p.radius ?? (loc.center ? (loc.center.kind === 'zip' ? 10 : 25) : undefined);
  let distSql = 'null::float8';
  if (loc.center) {
    const ll = `ll_to_earth(${arg(loc.center.lat)}, ${arg(loc.center.lon)})`;
    const m = arg(radiusMiles! * 1609.344);
    distSql = `earth_distance(ll_to_earth(b.lat,b.lon), ${ll}) / 1609.344`;
    where.push(`earth_box(${ll}, ${m}) @> ll_to_earth(b.lat, b.lon)`, `earth_distance(ll_to_earth(b.lat,b.lon), ${ll}) <= ${m}`);
  } else {
    if (loc.state || p.state) where.push(`b.state = ${arg((loc.state || p.state)!.toUpperCase())}`);
    if (p.city) where.push(`lower(b.city) = lower(${arg(p.city)})`);
  }
  if (p.category.length) where.push(`b.category_slug = any(${arg(p.category)}::text[])`);
  if (p.keyword) {
    const kw = arg(`%${p.keyword.replace(/[%_\\]/g, (m) => '\\' + m)}%`);
    where.push(`(${opts.matchNames === false ? 'false' : `b.name ilike ${kw}`} or b.raw_category ilike ${kw} or b.category_slug in (select slug from industry_categories where name ilike ${kw} or exists (select 1 from unnest(keywords) k where k ilike ${kw} or ${arg(p.keyword.toLowerCase())} ilike '%' || k || '%')))`);
  }
  if (p.service && SERVICES.some((s) => s.slug === p.service)) where.push(`${arg(p.service)} = any(s.services)`);
  // Cold-call mode: hide businesses whose website we found ourselves (they're no longer prospects).
  if (config.coldCallOnly) where.push(`s.website_status <> 'verified'`);
  if (p.websiteStatus.length) {
    // "No website found" also covers listings with no website that haven't been re-checked yet.
    const extra = p.websiteStatus.includes('no_website_found') ? ` or (s.website_status = 'unknown' and b.website is null)` : '';
    where.push(`(s.website_status = any(${arg(p.websiteStatus)}::text[])${extra})`);
  }
  for (const c of p.contact) {
    if (c === 'phone') where.push('b.phone is not null');
    if (c === 'email') where.push('b.email is not null');
    if (c === 'website') where.push('b.website is not null');
    if (c === 'social') where.push(`b.social <> '{}'::jsonb`);
  }
  if (p.opportunity.length) {
    const ops = p.opportunity.includes('no_website_found') || p.opportunity.includes('no_website_listed') ? [...new Set([...p.opportunity, 'no_website_found', 'no_website_listed'])] : p.opportunity;
    where.push(`s.opportunity_codes && ${arg(ops)}::text[]`);
  }
  if (p.minScore !== undefined) where.push(`s.score >= ${arg(p.minScore)}`);
  if (p.freshnessDays) where.push(`greatest(b.source_timestamp, b.last_verified_at) >= now() - make_interval(days => ${arg(Math.round(p.freshnessDays))})`);

  const sort = p.sort || (loc.center ? 'score' : 'score');
  const order = {
    score: `s.score desc, ${loc.center ? 'distance_mi asc,' : ''} b.id`,
    distance: loc.center ? 'distance_mi asc, b.id' : 's.score desc, b.id',
    name: 'b.name asc, b.id',
    freshness: 'greatest(b.source_timestamp, b.last_verified_at) desc nulls last, b.id',
  }[sort];
  const pageSize = p.pageSize || 25, page = p.page || 1;
  const sql = `select b.id, b.name, b.category_slug, c.name as category_name, b.city, b.state, b.postcode, b.address_line, b.lat, b.lon,
      b.phone, b.email, b.website, b.social, b.source_url, b.source_timestamp, b.last_verified_at, b.possibly_outdated,
      ds.name as source_name, ds.license as source_license,
      s.score, s.confidence, s.website_status, s.opportunity_codes, s.opportunities, s.services,
      ${distSql} as distance_mi, count(*) over() as total
    from businesses b
    join opportunity_scores s on s.business_id = b.id
    join data_sources ds on ds.id = b.source_id
    left join industry_categories c on c.slug = b.category_slug
    where ${where.join(' and ')}
    order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`;
  const rows = await q<Row>(sql, args);
  const total = rows[0]?.total ?? 0;
  const suggestions: string[] = [];
  if (total < 5) {
    if (loc.center && (radiusMiles || 0) < 200) suggestions.push(`expand_radius:${Math.min(250, (radiusMiles || 25) * 2)}`);
    if (p.category.length || p.keyword) suggestions.push('broaden_industry');
    if (p.websiteStatus.length || p.contact.length || p.opportunity.length || p.minScore || p.freshnessDays || p.service) suggestions.push('remove_filters');
  }
  return { results: rows, total, center: loc.center, radiusMiles: radiusMiles ?? null, notice: loc.error && !loc.center ? loc.error : null, suggestions, durationMs: Date.now() - t0, page, pageSize };
}

const freshness = (r: Row) => [r.source_timestamp, r.last_verified_at].filter(Boolean).map((d: any) => new Date(d)).sort((a, b) => +b - +a)[0] || null;

/** Summary visible to every signed-in user: never includes the business name, contact values or
 *  street address, so a locked lead can't simply be looked up and called. */
export function previewOf(r: Row) {
  return {
    id: r.id, name: `${r.category_name || 'Local business'} (name hidden)`, nameHidden: true, category: r.category_slug, categoryName: r.category_name, city: r.city, state: r.state,
    distanceMi: r.distance_mi == null ? null : Math.round(r.distance_mi * 10) / 10,
    score: r.score, confidence: r.confidence, websiteStatus: r.website_status,
    opportunities: (r.opportunity_codes || []).map((c: string) => ({ code: c, label: OPPORTUNITY_LABELS[c] || c })),
    has: { phone: !!r.phone, email: !!r.email, website: !!r.website, social: r.social && Object.keys(r.social).length > 0 },
    source: { name: r.source_name, license: r.source_license },
    lastVerified: freshness(r), possiblyOutdated: r.possibly_outdated,
  };
}

/** Full lead: only returned after the server has confirmed entitlement. */
export function fullOf(r: Row, opts: { detailedAnalysis: boolean }) {
  const ops = (r.opportunities || []) as any[];
  const suggestion = primaryServiceSuggestion(r.opportunity_codes || []);
  return {
    ...previewOf(r), name: r.name, nameHidden: false,
    address: { line: r.address_line, city: r.city, state: r.state, postcode: r.postcode },
    lat: r.lat, lon: r.lon,
    phone: r.phone, phoneDisplay: formatPhone(r.phone), email: r.email, website: r.website, social: r.social || {},
    sourceUrl: r.source_url,
    opportunityDetails: opts.detailedAnalysis ? ops : ops.map((o) => ({ code: o.code, label: o.label, kind: o.kind })),
    suggestion: opts.detailedAnalysis ? suggestion : suggestion ? { service: suggestion.service } : null,
    services: r.services,
  };
}

export async function loadBusiness(id: number): Promise<Row | undefined> {
  return one<Row>(`select b.*, c.name as category_name, ds.name as source_name, ds.license as source_license, ds.attribution,
      s.score, s.confidence, s.website_status, s.opportunity_codes, s.opportunities, s.services, null::float8 as distance_mi
    from businesses b join opportunity_scores s on s.business_id=b.id join data_sources ds on ds.id=b.source_id
    left join industry_categories c on c.slug=b.category_slug
    where b.id=$1 and b.removed_at is null`, [id]);
}

export async function latestCheck(id: number) {
  return one<any>(`select * from website_checks where business_id=$1 order by checked_at desc limit 1`, [id]);
}
