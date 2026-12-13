// Safe, lightweight public website checks.
// Guards: http/https only, ports 80/443, DNS resolved and validated at connect time
// (blocks private, loopback, link-local, CGNAT, multicast and metadata ranges, and so
// defeats DNS rebinding), manual redirects (max 5, each re-validated), 8 s timeouts,
// 1.5 MB body cap, robots.txt respected, at most 8 link probes per site.
import dns from 'node:dns';
import net from 'node:net';
import { Agent } from 'undici';
import { config } from '../config';
import { q } from '../db';
import { socialKind } from './normalize';
import { rescoreBusinesses } from './rescore';
import { pool } from '../db';
import { discoverWebsite } from './website-discovery';

export const USER_AGENT = `LeadFinderBot/1.0 (+${config.appUrl}/data-sources)`;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 5;

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === '::' || l === '::1') return true;
    const mapped = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(l) || l.startsWith('64:ff9b:') || l.startsWith('2001:db8');
  }
  return true;
}

export function validateUrl(raw: string): URL {
  const u = new URL(raw);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('blocked_protocol');
  if (u.username || u.password) throw new Error('blocked_credentials');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('blocked_port');
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) {
    if (!config.websiteCheckAllowPrivate) throw new Error('blocked_host');
  }
  if (net.isIP(h.replace(/^\[|\]$/g, '')) && isPrivateIp(h.replace(/^\[|\]$/g, '')) && !config.websiteCheckAllowPrivate) throw new Error('blocked_ip');
  return u;
}

const safeLookup: any = (hostname: string, opts: any, cb: any) => {
  dns.lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const list = addrs as dns.LookupAddress[];
    const bad = list.find((a) => isPrivateIp(a.address));
    if (bad && !config.websiteCheckAllowPrivate) return cb(Object.assign(new Error('blocked_private_address'), { code: 'EBLOCKED' }));
    if (opts?.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
};
const agent = new Agent({ connect: { lookup: safeLookup, timeout: TIMEOUT_MS }, headersTimeout: TIMEOUT_MS, bodyTimeout: TIMEOUT_MS });

type Fetched = { status: number; finalUrl: string; html: string; ms: number; redirectedToHttps: boolean };

export async function safeFetch(raw: string, method: 'GET' | 'HEAD' = 'GET'): Promise<Fetched> {
  let url = validateUrl(raw);
  const startProto = url.protocol;
  const t0 = Date.now();
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { method, redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*;q=0.5' }, dispatcher: agent } as any);
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel().catch(() => {});
        url = validateUrl(new URL(res.headers.get('location')!, url).toString());
        continue;
      }
      let html = '';
      if (method === 'GET' && res.body && /html|xml|text/i.test(res.headers.get('content-type') || 'text/html')) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = []; let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          n += value.length;
          if (n > MAX_BYTES) { await reader.cancel(); break; }
          chunks.push(value);
        }
        html = Buffer.concat(chunks).toString('utf8');
      } else await res.body?.cancel().catch(() => {});
      return { status: res.status, finalUrl: url.toString(), html, ms: Date.now() - t0, redirectedToHttps: startProto === 'http:' && url.protocol === 'https:' };
    } finally { clearTimeout(timer); }
  }
  throw new Error('too_many_redirects');
}

async function robotsAllows(u: URL): Promise<boolean> {
  try {
    const r = await safeFetch(`${u.protocol}//${u.host}/robots.txt`);
    if (r.status >= 400) return true;
    let applies = false; const dis: string[] = []; const allow: string[] = [];
    for (const line of r.html.split(/\r?\n/)) {
      const [k, ...rest] = line.split(':'); const v = rest.join(':').trim(); const key = k.trim().toLowerCase();
      if (key === 'user-agent') applies = v === '*' || /leadfinderbot/i.test(v);
      else if (applies && key === 'disallow' && v) dis.push(v);
      else if (applies && key === 'allow' && v) allow.push(v);
    }
    const p = u.pathname || '/';
    const longest = (arr: string[]) => Math.max(-1, ...arr.filter((x) => p.startsWith(x)).map((x) => x.length));
    return longest(dis) <= longest(allow) || longest(dis) === -1;
  } catch { return true; }
}

const BOOKING = /(book(ing)?[\s-]*(now|online|an? appointment)|schedule (an )?appointment|request (an )?appointment|calendly\.com|squareup\.com\/appointments|vagaro\.com|booksy\.com|mindbodyonline|schedulicity|acuityscheduling|setmore|opentable\.com|resy\.com|zocdoc\.com|localmed|nexhealth)/i;
const ORDERING = /(order[\s-]*(online|now|pickup|delivery)|doordash\.com|ubereats\.com|grubhub\.com|toasttab\.com|chownow\.com|slicelife\.com|square\.site|clover\.com\/online-ordering|menufy\.com|beyondmenu)/i;

export function analyzeHtml(html: string, baseUrl: string) {
  const text = html.slice(0, MAX_BYTES);
  const pick = (re: RegExp) => (text.match(re)?.[1] || '').replace(/\s+/g, ' ').trim();
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i) || null;
  const metaDesc = pick(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) || pick(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i) || null;
  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(text);
  const hasH1 = /<h1[\s>]/i.test(text);
  const links = [...text.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)].map((m) => m[1]);
  const abs = links.map((l) => { try { return new URL(l, baseUrl).toString(); } catch { return null; } }).filter(Boolean) as string[];
  const social: Record<string, string> = {};
  for (const l of abs) { const k = socialKind(l); if (k && k !== 'directory' && !social[k]) social[k] = l; }
  const hasTel = /href=["']tel:/i.test(text) || /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/.test(text.replace(/<[^>]+>/g, ' '));
  const hasMail = /href=["']mailto:/i.test(text) || /contact/i.test(links.join(' '));
  const imgs = [...text.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const accessibility = {
    htmlLang: /<html[^>]+lang=["'][^"']+["']/i.test(text),
    imagesTotal: imgs.length,
    imagesMissingAlt: imgs.filter((i) => !/\balt=/i.test(i)).length,
  };
  const host = new URL(baseUrl).host;
  const internal = [...new Set(abs.filter((l) => { try { const u = new URL(l); return u.host === host && /^https?:/.test(u.protocol); } catch { return false; } }))];
  return { title, metaDesc, hasViewport, hasH1, social, hasContact: hasTel || hasMail, hasBooking: BOOKING.test(text), hasOrdering: ORDERING.test(text), accessibility, internalLinks: internal };
}

export type CheckOutcome = Record<string, any> & { status_class: string; evidence: string[] };

export async function checkWebsite(website: string | null, social: Record<string, string>, opts: { searchDiscovery?: (q: string) => Promise<string | null>; name?: string; city?: string | null; state?: string | null; phone?: string | null; guessDomains?: boolean } = {}): Promise<CheckOutcome> {
  const evidence: string[] = [];
  if (!website) {
    if (!opts.name) {
      evidence.push('No website listed in OpenStreetMap.');
      return { status_class: Object.keys(social).length ? 'social_only' : 'unknown', evidence, social_links: social };
    }
    let tried: string[] = [];
    if (opts.guessDomains !== false) {
      const d = await discoverWebsite({ name: opts.name, city: opts.city, state: opts.state, phone: opts.phone }).catch(() => ({ url: null, tried: [] as string[] }));
      tried = d.tried;
      if (d.url) { evidence.push(`Website found at ${d.url} (homepage matches this business).`); website = d.url; }
    }
    if (!website && opts.searchDiscovery) {
      const found = await opts.searchDiscovery(`${opts.name} ${opts.city || ''}`.trim()).catch(() => null);
      if (found) { evidence.push(`Website found via web search: ${found}`); website = found; }
    }
    if (!website) {
      evidence.push('No website listed in OpenStreetMap.');
      if (tried.length) evidence.push(`Checked ${tried.length} likely web addresses (e.g. ${tried.slice(0, 3).join(', ')}); none belonged to this business.`);
      if (opts.searchDiscovery) evidence.push('Web search found no matching independent website.');
      return { status_class: Object.keys(social).length ? 'social_only' : 'no_website_found', evidence, social_links: social, tried_domains: tried };
    }
  }
  let u: URL;
  try { u = validateUrl(website); } catch (e: any) { return { status_class: 'unknown', url: website, error: e.message, evidence: [`URL rejected by safety checks (${e.message}).`] }; }
  if (!(await robotsAllows(u))) return { status_class: 'unknown', url: website, evidence: ['robots.txt disallows automated checks; respected.'] };
  let page: Fetched;
  try { page = await safeFetch(u.toString()); }
  catch (e: any) {
    const msg = e?.cause?.code || e?.code || e?.message || 'fetch_failed';
    return { status_class: 'unavailable', url: website, error: String(msg), evidence: [`Listed website could not be reached (${msg}).`] };
  }
  if (page.status >= 400) return { status_class: 'unavailable', url: website, final_url: page.finalUrl, http_status: page.status, load_ms: page.ms, evidence: [`Listed website returned HTTP ${page.status}.`] };
  const a = analyzeHtml(page.html, page.finalUrl);
  const httpsFinal = page.finalUrl.startsWith('https:');
  let httpsAvailable = httpsFinal;
  if (!httpsFinal) { try { const r = await safeFetch(page.finalUrl.replace(/^http:/, 'https:'), 'HEAD'); httpsAvailable = r.status < 400; } catch { httpsAvailable = false; } }
  let broken = 0; const probes = a.internalLinks.slice(0, 8);
  for (const l of probes) { try { const r = await safeFetch(l, 'HEAD'); if (r.status >= 400 && r.status !== 405) broken++; } catch { broken++; } }
  evidence.push(`Homepage responded HTTP ${page.status} in ${page.ms} ms.`);
  return {
    status_class: 'verified', url: website, final_url: page.finalUrl, http_status: page.status, https: httpsAvailable, https_redirect: page.redirectedToHttps,
    has_viewport: a.hasViewport, load_ms: page.ms, bytes: page.html.length, title: a.title, meta_description: a.metaDesc, has_h1: a.hasH1,
    has_booking: a.hasBooking, has_ordering: a.hasOrdering, has_contact_info: a.hasContact, broken_links: broken, links_checked: probes.length,
    accessibility: a.accessibility, social_links: { ...social, ...a.social }, evidence,
  };
}

/** Optional licensed search provider (Brave Search API) for "no website found" verification. */
export async function braveDiscovery(query: string): Promise<string | null> {
  if (!config.braveSearchKey) return null;
  const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`, { headers: { 'X-Subscription-Token': config.braveSearchKey, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`brave ${r.status}`);
  const j: any = await r.json();
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 3);
  for (const res of j?.web?.results || []) {
    const host = new URL(res.url).hostname.replace(/^www\./, '');
    if (socialKind(res.url) || /yelp|yellowpages|mapquest|bbb\.org|manta|tripadvisor|facebook|google/.test(host)) continue;
    if (tokens.some((t) => host.includes(t.replace(/[^a-z0-9]/g, '')))) return `https://${host}/`;
  }
  return null;
}

export async function runCheckForBusiness(businessId: number) {
  const b = (await pool.query(`select id, name, city, state, phone, website, social from businesses where id=$1`, [businessId])).rows[0];
  if (!b) throw new Error('not found');
  const o = await checkWebsite(b.website, b.social || {}, { name: b.name, city: b.city, state: b.state, phone: b.phone, guessDomains: !config.websiteCheckAllowPrivate || process.env.WEBSITE_GUESS === 'yes', searchDiscovery: config.braveSearchKey ? braveDiscovery : undefined });
  await q(`insert into website_checks (business_id, url, final_url, status_class, http_status, https, https_redirect, has_viewport, load_ms, bytes, title,
      meta_description, has_h1, has_booking, has_ordering, has_contact_info, broken_links, links_checked, accessibility, social_links, evidence, error)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
    [businessId, o.url ?? null, o.final_url ?? null, o.status_class, o.http_status ?? null, o.https ?? null, o.https_redirect ?? null, o.has_viewport ?? null,
      o.load_ms ?? null, o.bytes ?? null, o.title ?? null, o.meta_description ?? null, o.has_h1 ?? null, o.has_booking ?? null, o.has_ordering ?? null,
      o.has_contact_info ?? null, o.broken_links ?? null, o.links_checked ?? null, JSON.stringify(o.accessibility || {}), JSON.stringify(o.social_links || {}),
      JSON.stringify(o.evidence), o.error ?? null]);
  if (o.status_class === 'verified') await q(`update businesses set last_verified_at=now() where id=$1`, [businessId]);
  await rescoreBusinesses(pool, [businessId]);
  return o;
}
