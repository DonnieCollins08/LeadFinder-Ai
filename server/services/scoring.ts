// Deterministic opportunity scoring (no AI calls). The score measures how strong the
// available *evidence* is for a sellable opportunity, not a purchase probability.

export type WebsiteStatus = 'verified' | 'no_website_found' | 'unavailable' | 'social_only' | 'unknown' | 'conflicting';

export type CheckRow = {
  status_class: WebsiteStatus; http_status: number | null; https: boolean | null; has_viewport: boolean | null;
  load_ms: number | null; title: string | null; meta_description: string | null; has_h1: boolean | null;
  has_booking: boolean | null; has_ordering: boolean | null; has_contact_info: boolean | null;
  broken_links: number | null; social_links: Record<string, string>; checked_at: string | Date;
};

export type BusinessForScore = {
  category_slug: string | null; phone: string | null; email: string | null; website: string | null;
  social: Record<string, string>; conflict_flags: string[]; start_date: string | null;
  source_timestamp: string | Date | null; last_verified_at: string | Date | null; possibly_outdated: boolean;
};

export type Opportunity = { code: string; label: string; detail: string; weight: number; kind: 'gap' | 'support' };

export const SERVICES: { slug: string; name: string; codes: string[]; categoryFit?: boolean }[] = [
  { slug: 'web_design', name: 'Website design & development', codes: ['no_website_listed', 'no_website_found', 'website_unavailable', 'social_only', 'poor_mobile', 'no_https', 'slow_site', 'missing_contact_on_site', 'no_online_booking', 'no_online_ordering', 'broken_links', 'limited_digital_presence', 'recently_opened'] },
  { slug: 'seo', name: 'SEO', codes: ['weak_seo', 'slow_site', 'poor_mobile', 'no_website_listed', 'no_website_found', 'social_only', 'limited_digital_presence', 'recently_opened'] },
  { slug: 'social_media', name: 'Social media marketing', codes: ['limited_digital_presence', 'no_social_found', 'recently_opened', 'no_website_listed'] },
  { slug: 'automation', name: 'Business automation', codes: ['no_online_booking', 'no_online_ordering', 'missing_contact_on_site', 'social_only'] },
  { slug: 'it_services', name: 'IT services', codes: ['no_https', 'website_unavailable', 'broken_links', 'slow_site'] },
  { slug: 'graphic_design', name: 'Graphic design & branding', codes: ['no_website_listed', 'no_website_found', 'social_only', 'limited_digital_presence', 'recently_opened'] },
  { slug: 'cleaning', name: 'Commercial cleaning', codes: ['recently_opened'], categoryFit: true },
  { slug: 'landscaping', name: 'Commercial landscaping', codes: ['recently_opened'], categoryFit: true },
  { slug: 'recruitment', name: 'Recruitment', codes: ['recently_opened'], categoryFit: true },
  { slug: 'sales_general', name: 'General B2B sales', codes: ['recently_opened', 'limited_digital_presence'], categoryFit: true },
];

const BOOKING_CATS = new Set(['salon', 'barbershop', 'dentist', 'medical', 'gym', 'auto_repair', 'veterinary', 'car_wash', 'lodging', 'education']);
const ORDERING_CATS = new Set(['restaurant', 'cafe', 'fast_food', 'bakery', 'bar']);

export const OPPORTUNITY_LABELS: Record<string, string> = {
  no_website_listed: 'No website listed in source data',
  no_website_found: 'No website found',
  website_unavailable: 'Website appears unavailable',
  social_only: 'Social media only, no website',
  poor_mobile: 'Not mobile-optimized',
  no_https: 'No HTTPS',
  slow_site: 'Slow-loading website',
  missing_contact_on_site: 'No contact info on website',
  no_online_booking: 'No online booking found',
  no_online_ordering: 'No online ordering found',
  weak_seo: 'Weak SEO basics',
  broken_links: 'Broken links',
  limited_digital_presence: 'Limited digital presence',
  no_social_found: 'No social profiles found',
  recently_opened: 'Recently opened',
  phone_available: 'Phone number available',
  email_available: 'Email available',
  social_presence: 'Social media presence',
  active_listing: 'Active listing',
};

function d(v: string | Date | null | undefined) { return v ? new Date(v) : null; }

export function websiteStatusFor(b: BusinessForScore, check: CheckRow | null): { status: WebsiteStatus; note: string } {
  if (check) return { status: check.status_class, note: `Checked ${new Date(check.checked_at).toISOString().slice(0, 10)}` };
  if (b.conflict_flags.includes('website')) return { status: 'conflicting', note: 'Source lists more than one website' };
  if (b.website) return { status: 'unknown', note: 'Website listed in source, not yet checked' };
  if (Object.keys(b.social || {}).length) return { status: 'social_only', note: 'Only social profiles listed in source' };
  return { status: 'unknown', note: 'No website listed in source data (not proof that none exists)' };
}

export function scoreBusiness(b: BusinessForScore, check: CheckRow | null, now = new Date()) {
  const ops: Opportunity[] = [];
  const add = (code: string, weight: number, detail: string, kind: Opportunity['kind'] = 'gap') =>
    ops.push({ code, label: OPPORTUNITY_LABELS[code] || code, detail, weight, kind });
  const ws = websiteStatusFor(b, check);
  const hasSocial = Object.keys(b.social || {}).length > 0 || Object.keys(check?.social_links || {}).length > 0;

  if (check) {
    if (check.status_class === 'no_website_found') add('no_website_found', 45, 'No independent website found across checked sources.');
    if (check.status_class === 'unavailable') add('website_unavailable', 40, `Listed website did not load${check.http_status ? ` (HTTP ${check.http_status})` : ''}.`);
    if (check.status_class === 'social_only') add('social_only', 35, 'Only social media profiles were found, no independent website.');
    if (check.status_class === 'verified') {
      if (check.https === false) add('no_https', 15, 'Site does not load over HTTPS.');
      if (check.has_viewport === false) add('poor_mobile', 20, 'No mobile viewport configuration found.');
      if ((check.load_ms ?? 0) > 4000) add('slow_site', 12, `Homepage took ${(check.load_ms! / 1000).toFixed(1)}s to load.`);
      if (check.has_contact_info === false) add('missing_contact_on_site', 10, 'No phone number or email found on the homepage.');
      if (b.category_slug && BOOKING_CATS.has(b.category_slug) && check.has_booking === false) add('no_online_booking', 10, 'No online booking link found on the homepage.');
      if (b.category_slug && ORDERING_CATS.has(b.category_slug) && check.has_ordering === false) add('no_online_ordering', 10, 'No online ordering link found on the homepage.');
      const seoGaps = [!check.title && 'title', !check.meta_description && 'meta description', check.has_h1 === false && 'H1 heading'].filter(Boolean);
      if (seoGaps.length) add('weak_seo', 5 + 3 * seoGaps.length, `Missing ${seoGaps.join(', ')}.`);
      if ((check.broken_links ?? 0) > 0) add('broken_links', 8, `${check.broken_links} broken link(s) among the links checked.`);
      if (!hasSocial) add('no_social_found', 6, 'No social profiles linked from the site or listed in source.');
    }
  } else {
    if (ws.status === 'social_only') add('social_only', 30, 'Source lists social profiles but no independent website (not yet verified).');
    else if (!b.website && ws.status === 'unknown') add('no_website_listed', 25, 'No website listed in OpenStreetMap. Not yet verified with other sources.');
  }
  if (!b.website && !hasSocial && !b.email) add('limited_digital_presence', 10, 'No website, email or social profile in the available data.');

  const sd = b.start_date?.match(/^(\d{4})(?:-(\d{2}))?/);
  if (sd) {
    const opened = new Date(Number(sd[1]), sd[2] ? Number(sd[2]) - 1 : 0, 1);
    const months = (+now - +opened) / (30.44 * 864e5);
    if (months >= 0 && months <= 18) add('recently_opened', 15, `Source lists an opening date of ${b.start_date}.`);
  }
  // Supporting evidence: makes an opportunity actionable but is not itself a gap.
  if (b.phone) add('phone_available', 10, 'Public business phone number available.', 'support');
  if (b.email) add('email_available', 5, 'Public business email available.', 'support');
  if (hasSocial) add('social_presence', 5, 'Social media presence detected.', 'support');
  const lastTouch = [d(b.source_timestamp), d(b.last_verified_at), check ? d(check.checked_at) : null].filter(Boolean).sort((a, c) => +c! - +a!)[0];
  const ageDays = lastTouch ? (+now - +lastTouch) / 864e5 : 9999;
  if (ageDays < 730 && !b.possibly_outdated) add('active_listing', 5, 'Listing edited or verified within the last two years.', 'support');

  const gaps = ops.filter((o) => o.kind === 'gap');
  const gapScore = gaps.reduce((s, o) => s + o.weight, 0);
  const support = ops.filter((o) => o.kind === 'support').reduce((s, o) => s + o.weight, 0);
  const score = gaps.length ? Math.min(100, gapScore + support) : Math.min(20, support);

  let confidence: 'low' | 'medium' | 'high' = 'low';
  if (check && (+now - +new Date(check.checked_at)) / 864e5 < 90) confidence = 'high';
  else if (ageDays < 730 && (b.phone || b.website)) confidence = 'medium';
  if (b.conflict_flags.length && confidence === 'high') confidence = 'medium';

  const codes = gaps.map((g) => g.code);
  const services = SERVICES.filter((s) => s.categoryFit || s.codes.some((c) => codes.includes(c))).map((s) => s.slug);
  return { score, confidence, website_status: ws.status, website_note: ws.note, opportunities: ops, opportunity_codes: codes, services };
}

export function primaryServiceSuggestion(codes: string[]): { service: string; approach: string } | null {
  if (codes.some((c) => ['no_website_found', 'no_website_listed', 'social_only'].includes(c)))
    return { service: 'Website development', approach: 'Offer a mobile-friendly website with clear contact details and, where relevant, online booking or ordering.' };
  if (codes.includes('website_unavailable')) return { service: 'Website repair / hosting', approach: 'Let them know their listed website is not loading and offer to restore or rebuild it.' };
  if (codes.some((c) => ['poor_mobile', 'slow_site', 'no_https'].includes(c))) return { service: 'Website modernization', approach: 'Offer a mobile-optimized, secure (HTTPS), faster version of their current site.' };
  if (codes.includes('no_online_booking') || codes.includes('no_online_ordering')) return { service: 'Booking / ordering automation', approach: 'Offer an online booking or ordering integration so customers can act without calling.' };
  if (codes.includes('weak_seo')) return { service: 'SEO', approach: 'Offer a basic on-page SEO tune-up: titles, descriptions and headings.' };
  if (codes.includes('recently_opened')) return { service: 'Launch marketing', approach: 'Offer launch-stage services that help a new business get found.' };
  return null;
}
