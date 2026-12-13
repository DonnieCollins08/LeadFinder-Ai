// Normalization of raw source records (OpenStreetMap tags) into business rows.
// Nothing here invents data: missing values stay null.
import crypto from 'node:crypto';

export type RawOsm = {
  src: 'osm'; kind?: 'place'; osm_type: 'node' | 'way'; osm_id: number; lat: number; lon: number;
  version?: number; timestamp?: string | null; state: string; tags: Record<string, string>;
};

const AMENITY_MAP: Record<string, string> = {
  restaurant: 'restaurant', cafe: 'cafe', fast_food: 'fast_food', bar: 'bar', pub: 'bar', biergarten: 'bar',
  nightclub: 'bar', ice_cream: 'bakery', food_court: 'restaurant', dentist: 'dentist', doctors: 'medical',
  clinic: 'medical', veterinary: 'veterinary', pharmacy: 'pharmacy', car_wash: 'car_wash', car_rental: 'car_dealer',
  fuel: 'fuel', bank: 'finance', money_transfer: 'finance', payment_centre: 'finance', childcare: 'education',
  kindergarten: 'education', driving_school: 'education', language_school: 'education', music_school: 'education',
  cinema: 'leisure', theatre: 'leisure', events_venue: 'leisure', studio: 'professional', vehicle_inspection: 'auto_repair',
  car_repair: 'auto_repair', towing: 'towing', boat_rental: 'leisure', bicycle_rental: 'retail_other', funeral_hall: 'professional',
  crematorium: 'professional', dojo: 'gym', animal_boarding: 'veterinary', animal_training: 'veterinary',
  internet_cafe: 'cafe', marketplace: 'retail_other', post_office: 'office_other', printer: 'professional',
  self_storage: 'office_other', social_facility: 'office_other', spa: 'salon',
};
const SHOP_MAP: Record<string, string> = {
  hairdresser: 'salon', beauty: 'salon', cosmetics: 'salon', massage: 'salon', tattoo: 'salon', nail_salon: 'salon',
  barber: 'barbershop', car_repair: 'auto_repair', tyres: 'auto_repair', car_parts: 'auto_repair', car: 'car_dealer',
  motorcycle: 'car_dealer', clothes: 'retail_clothing', shoes: 'retail_clothing', boutique: 'retail_clothing',
  fashion: 'retail_clothing', supermarket: 'retail_grocery', convenience: 'retail_grocery', grocery: 'retail_grocery',
  greengrocer: 'retail_grocery', butcher: 'retail_grocery', deli: 'retail_grocery', alcohol: 'retail_grocery',
  beverages: 'retail_grocery', bakery: 'bakery', pastry: 'bakery', confectionery: 'bakery', hardware: 'retail_home',
  doityourself: 'retail_home', furniture: 'retail_home', appliance: 'retail_home', paint: 'retail_home',
  flooring: 'retail_home', kitchen: 'retail_home', bathroom_furnishing: 'retail_home', garden_centre: 'landscaping',
  laundry: 'cleaning', dry_cleaning: 'cleaning', pet: 'veterinary', pet_grooming: 'veterinary', optician: 'medical',
  medical_supply: 'medical', hearing_aids: 'medical', chemist: 'pharmacy', car_wash: 'car_wash',
};
const CRAFT_MAP: Record<string, string> = {
  electrician: 'electrician', plumber: 'plumber', hvac: 'plumber', roofer: 'roofer', builder: 'construction',
  carpenter: 'trades_other', painter: 'trades_other', gardener: 'landscaping', landscaper: 'landscaping',
  cleaning: 'cleaning', locksmith: 'trades_other', glaziery: 'trades_other', floorer: 'trades_other',
  tiler: 'trades_other', stonemason: 'trades_other', metal_construction: 'trades_other', welder: 'trades_other',
  hairdresser: 'salon', brewery: 'bar', winery: 'bar', distillery: 'bar', caterer: 'restaurant', confectionery: 'bakery',
  insulation: 'construction', window_construction: 'construction', plasterer: 'construction', scaffolder: 'construction',
};
const OFFICE_MAP: Record<string, string> = {
  lawyer: 'professional', accountant: 'professional', tax_advisor: 'professional', insurance: 'professional',
  estate_agent: 'professional', financial: 'professional', financial_advisor: 'professional', architect: 'professional',
  consulting: 'professional', notary: 'professional', engineer: 'professional', surveyor: 'professional',
  employment_agency: 'professional', advertising_agency: 'office_other', it: 'office_other', company: 'office_other',
  construction_company: 'construction', electrician: 'electrician', plumber: 'plumber', moving_company: 'office_other',
  cleaning: 'cleaning', landscaping: 'landscaping', property_management: 'professional',
};
const LEISURE_MAP: Record<string, string> = {
  fitness_centre: 'gym', sports_centre: 'gym', dance: 'gym', sauna: 'salon', tanning_salon: 'salon',
};

export function categorize(tags: Record<string, string>): { slug: string; raw: string } {
  const pairs: [string, Record<string, string>][] = [
    ['craft', CRAFT_MAP], ['shop', SHOP_MAP], ['amenity', AMENITY_MAP], ['office', OFFICE_MAP], ['leisure', LEISURE_MAP],
  ];
  // Name-based hints for categories OSM tags rarely capture precisely (e.g. towing).
  const name = (tags.name || '').toLowerCase();
  if (/\btow(ing)?\b|wrecker/.test(name) || tags.service === 'towing') return { slug: 'towing', raw: rawCat(tags) };
  for (const [k, m] of pairs) {
    const v = tags[k];
    if (v && m[v]) return { slug: m[v], raw: `${k}=${v}` };
  }
  if (tags.healthcare) return { slug: tags.healthcare === 'dentist' ? 'dentist' : 'medical', raw: `healthcare=${tags.healthcare}` };
  if (tags.tourism) return { slug: 'lodging', raw: `tourism=${tags.tourism}` };
  if (tags.leisure) return { slug: 'leisure', raw: `leisure=${tags.leisure}` };
  if (tags.shop) return { slug: 'retail_other', raw: `shop=${tags.shop}` };
  if (tags.office) return { slug: 'office_other', raw: `office=${tags.office}` };
  if (tags.craft) return { slug: 'trades_other', raw: `craft=${tags.craft}` };
  return { slug: 'other', raw: rawCat(tags) };
}
function rawCat(t: Record<string, string>) {
  for (const k of ['craft', 'shop', 'amenity', 'office', 'healthcare', 'leisure', 'tourism']) if (t[k]) return `${k}=${t[k]}`;
  return 'unknown';
}

/** US phone → E.164, or null if not a plausible NANP number. */
export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(/[;,/]| or /i)[0];
  let d = first.replace(/(ext|x|#).*$/i, '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10) return null;
  if (/^[01]/.test(d) || /^\d{3}[01]/.test(d)) return null; // invalid area/exchange code
  return `+1${d}`;
}
export function formatPhone(e164?: string | null) {
  if (!e164) return null;
  const d = e164.replace(/^\+1/, '');
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const e = raw.split(/[;,\s]/)[0].trim().replace(/^mailto:/i, '').toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : null;
}

const SOCIAL_HOSTS: Record<string, string> = {
  'facebook.com': 'facebook', 'fb.com': 'facebook', 'instagram.com': 'instagram', 'twitter.com': 'twitter', 'x.com': 'twitter',
  'linkedin.com': 'linkedin', 'youtube.com': 'youtube', 'tiktok.com': 'tiktok', 'yelp.com': 'directory',
};
export function socialKind(url: string): string | null {
  try {
    const h = new URL(url).hostname.replace(/^(www|m|web)\./, '');
    for (const [host, kind] of Object.entries(SOCIAL_HOSTS)) if (h === host || h.endsWith('.' + host)) return kind;
  } catch {}
  return null;
}

export function normalizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let u = raw.split(/[;\s]/)[0].trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
  try {
    const p = new URL(u);
    if (!['http:', 'https:'].includes(p.protocol) || !p.hostname.includes('.')) return null;
    p.hash = '';
    return p.toString();
  } catch { return null; }
}

function socialFromTags(t: Record<string, string>) {
  const social: Record<string, string> = {};
  const add = (kind: string, v?: string) => {
    if (!v) return;
    let url = v.trim();
    if (!/^https?:/i.test(url)) {
      const handle = url.replace(/^@/, '');
      const base: Record<string, string> = { facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', twitter: 'https://x.com/', tiktok: 'https://www.tiktok.com/@', youtube: 'https://www.youtube.com/' };
      if (!base[kind] || !/^[\w.\-]+$/.test(handle)) return;
      url = base[kind] + handle;
    }
    const n = normalizeUrl(url);
    if (n) social[kind] = n;
  };
  add('facebook', t['contact:facebook'] || t.facebook);
  add('instagram', t['contact:instagram'] || t.instagram);
  add('twitter', t['contact:twitter'] || t.twitter);
  add('linkedin', t['contact:linkedin']);
  add('youtube', t['contact:youtube']);
  add('tiktok', t['contact:tiktok']);
  return social;
}

export type NormalizedBusiness = {
  source_ref: string; source_url: string; name: string; category_slug: string; raw_category: string; brand: string | null;
  address_line: string | null; city: string | null; state: string; postcode: string | null; lat: number; lon: number;
  phone: string | null; email: string | null; website: string | null; social: Record<string, string>;
  opening_hours: string | null; start_date: string | null; source_version: number | null; source_timestamp: string | null;
  last_verified_at: string | null; possibly_outdated: boolean; conflict_flags: string[]; dedupe_key: string;
  raw_tags: Record<string, string>; content_hash: string; contacts: { kind: string; value: string; normalized: string | null; source_tag: string }[];
};

export function normalizeOsm(r: RawOsm, now = new Date()): NormalizedBusiness | null {
  return normalizeRecord({ source_ref: `osm:${r.osm_type}:${r.osm_id}`, source_url: `https://www.openstreetmap.org/${r.osm_type}/${r.osm_id}`,
    lat: r.lat, lon: r.lon, state: r.state, tags: r.tags || {}, version: r.version ?? null, timestamp: r.timestamp ?? null }, now);
}

export type GenericRecord = { source_ref: string; source_url: string | null; lat: number; lon: number; state: string;
  tags: Record<string, string>; version: number | null; timestamp: string | null };

/** Normalize any source record expressed as OSM-style tags (admin CSV uploads are mapped to the same keys). */
export function normalizeRecord(r: GenericRecord, now = new Date()): NormalizedBusiness | null {
  const t = r.tags || {};
  const name = (t.name || '').trim();
  if (!name || name.length > 200) return null;
  if (Object.keys(t).some((k) => k.startsWith('disused:') || k.startsWith('was:'))) return null;
  const cat = categorize(t);
  const conflicts: string[] = [];
  const contacts: NormalizedBusiness['contacts'] = [];

  const phoneTags = ['phone', 'contact:phone', 'contact:mobile'].filter((k) => t[k]);
  const phones = phoneTags.map((k) => ({ k, v: t[k], n: normalizePhone(t[k]) }));
  for (const p of phones) contacts.push({ kind: 'phone', value: p.v, normalized: p.n, source_tag: p.k });
  const distinctPhones = new Set(phones.map((p) => p.n).filter(Boolean));
  if (distinctPhones.size > 1) conflicts.push('phone');

  const emailTags = ['email', 'contact:email'].filter((k) => t[k]);
  const emails = emailTags.map((k) => ({ k, v: t[k], n: normalizeEmail(t[k]) }));
  for (const e of emails) contacts.push({ kind: 'email', value: e.v, normalized: e.n, source_tag: e.k });
  if (new Set(emails.map((e) => e.n).filter(Boolean)).size > 1) conflicts.push('email');

  const webTags = ['website', 'contact:website', 'url'].filter((k) => t[k]);
  let website: string | null = null;
  const social = socialFromTags(t);
  const webs: string[] = [];
  for (const k of webTags) {
    const n = normalizeUrl(t[k]);
    contacts.push({ kind: 'website', value: t[k], normalized: n, source_tag: k });
    if (!n) continue;
    const sk = socialKind(n);
    if (sk && sk !== 'directory') { social[sk] = social[sk] || n; continue; }
    if (sk === 'directory') continue;
    webs.push(n);
  }
  const hosts = new Set(webs.map((w) => new URL(w).hostname.replace(/^www\./, '')));
  if (hosts.size > 1) conflicts.push('website');
  website = webs[0] || null;
  for (const [k, v] of Object.entries(social)) contacts.push({ kind: k as any, value: v, normalized: v, source_tag: 'social' });

  const hn = t['addr:housenumber'], street = t['addr:street'];
  const address_line = street ? [hn, street, t['addr:unit'] ? `Unit ${t['addr:unit']}` : null].filter(Boolean).join(' ') : null;
  const pcm = (t['addr:postcode'] || '').match(/^\d{5}/);
  const stateTag = (t['addr:state'] || '').toUpperCase();
  if (stateTag && stateTag.length === 2 && stateTag !== r.state) conflicts.push('state');

  const ts0 = r.timestamp ? new Date(r.timestamp) : null;
  const ts = ts0 && !isNaN(+ts0) ? ts0 : null;
  const checkDate = t.check_date && /^\d{4}-\d{2}-\d{2}/.test(t.check_date) ? new Date(t.check_date.slice(0, 10)) : null;
  const lastVerified = checkDate && !isNaN(+checkDate) ? checkDate : null;
  const freshest = [ts, lastVerified].filter(Boolean).sort((a, b) => +b! - +a!)[0] as Date | undefined;
  const ageYears = freshest ? (+now - +freshest) / (365.25 * 864e5) : 99;

  const phone = [...distinctPhones][0] || null;
  const email = emails.find((e) => e.n)?.n || null;
  const dedupe_key = `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}|${r.lat.toFixed(3)}|${r.lon.toFixed(3)}`;
  const row = {
    source_ref: r.source_ref,
    source_url: r.source_url || '',
    name, category_slug: cat.slug, raw_category: cat.raw, brand: t.brand || null,
    address_line, city: t['addr:city'] || null, state: r.state, postcode: pcm ? pcm[0] : null,
    lat: r.lat, lon: r.lon, phone, email, website, social,
    opening_hours: t.opening_hours || null, start_date: t.start_date || t.opening_date || null,
    source_version: r.version ?? null, source_timestamp: ts ? ts.toISOString() : null,
    last_verified_at: lastVerified ? lastVerified.toISOString() : null,
    possibly_outdated: ageYears > 5, conflict_flags: conflicts, dedupe_key, raw_tags: t, contacts,
  };
  const content_hash = crypto.createHash('sha1').update(JSON.stringify([row.name, row.category_slug, row.address_line, row.city, row.postcode, row.lat, row.lon, row.phone, row.email, row.website, row.social, row.opening_hours, row.source_version])).digest('hex');
  return { ...row, content_hash };
}
