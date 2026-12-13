import { describe, expect, it } from 'vitest';
import { normalizePhone, normalizeEmail, normalizeUrl, categorize, normalizeOsm } from '../../server/services/normalize';
import { scoreBusiness } from '../../server/services/scoring';
import { isPrivateIp, validateUrl, analyzeHtml } from '../../server/services/website-check';
import { csvCell } from '../../server/lib/csv';
import { safeReturnTo } from '../../server/lib/http';
import { verifyStripeSignature } from '../../server/billing/billing';
import { generatePitch } from '../../server/services/pitches';
import crypto from 'node:crypto';

describe('normalization', () => {
  it('phones', () => {
    expect(normalizePhone('+1 (419) 555-0101')).toBe('+14195550101');
    expect(normalizePhone('419.555.0101 ext 3')).toBe('+14195550101');
    expect(normalizePhone('555-0101')).toBeNull();
    expect(normalizePhone('+44 20 7946 0958')).toBeNull();
    expect(normalizePhone('(019) 555-0101')).toBeNull();
  });
  it('emails and urls', () => {
    expect(normalizeEmail('Info@Example.com; other@x.com')).toBe('info@example.com');
    expect(normalizeEmail('not an email')).toBeNull();
    expect(normalizeUrl('example.com/path')).toBe('https://example.com/path');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
  });
  it('categories', () => {
    expect(categorize({ name: 'Joe Towing', shop: 'car_repair' }).slug).toBe('towing');
    expect(categorize({ name: 'X', amenity: 'dentist' }).slug).toBe('dentist');
    expect(categorize({ name: 'X', craft: 'roofer' }).slug).toBe('roofer');
  });
  it('facebook in website tag is treated as social, not a website', () => {
    const n = normalizeOsm({ src: 'osm', osm_type: 'node', osm_id: 1, lat: 41, lon: -83, state: 'OH', tags: { name: 'A', shop: 'bakery', website: 'https://facebook.com/abakery' } })!;
    expect(n.website).toBeNull();
    expect(n.social.facebook).toContain('facebook.com/abakery');
  });
});

describe('opportunity scoring', () => {
  const base = { category_slug: 'towing', phone: '+14195550101', email: null, website: null, social: {}, conflict_flags: [], start_date: null, source_timestamp: new Date().toISOString(), last_verified_at: null, possibly_outdated: false };
  it('missing website in source is "unknown", never claimed as verified absence', () => {
    const s = scoreBusiness(base, null);
    expect(s.website_status).toBe('unknown');
    expect(s.opportunity_codes).toContain('no_website_listed');
    expect(s.opportunity_codes).not.toContain('no_website_found');
    expect(s.opportunities.every((o) => o.detail.length > 0)).toBe(true);
  });
  it('verified absence scores high with high confidence', () => {
    const s = scoreBusiness(base, { status_class: 'no_website_found', checked_at: new Date().toISOString(), social_links: {} } as any);
    expect(s.score).toBeGreaterThanOrEqual(70);
    expect(s.confidence).toBe('high');
  });
  it('a healthy website produces a low score', () => {
    const s = scoreBusiness({ ...base, website: 'https://x.com', social: { facebook: 'x' } }, { status_class: 'verified', https: true, has_viewport: true, load_ms: 800, title: 't', meta_description: 'd', has_h1: true, has_booking: true, has_ordering: true, has_contact_info: true, broken_links: 0, social_links: {}, checked_at: new Date().toISOString(), http_status: 200 });
    expect(s.score).toBeLessThanOrEqual(20);
  });
});

describe('website checker safety', () => {
  it('blocks private, loopback, link-local and metadata addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '0.0.0.0']) expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) expect(isPrivateIp(ip)).toBe(false);
  });
  it('rejects bad URLs', () => {
    for (const u of ['file:///etc/passwd', 'http://localhost/', 'http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://user:pw@example.com/', 'http://example.com:8080/', 'gopher://x']) expect(() => validateUrl(u)).toThrow();
    expect(() => validateUrl('https://example.com/')).not.toThrow();
  });
  it('extracts page signals', () => {
    const a = analyzeHtml('<html lang="en"><head><title>Joe</title><meta name="viewport" content="width=device-width"></head><body><h1>Hi</h1><a href="tel:5551234567">Call</a><a href="https://facebook.com/joe">fb</a><a href="https://calendly.com/joe">Book now</a><img src=x></body></html>', 'https://joe.example/');
    expect(a).toMatchObject({ title: 'Joe', hasViewport: true, hasH1: true, hasContact: true, hasBooking: true, hasOrdering: false });
    expect(a.social.facebook).toBeTruthy();
    expect(a.accessibility.imagesMissingAlt).toBe(1);
  });
});

describe('misc security helpers', () => {
  it('csv injection', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('a,b')).toBe('"a,b"');
  });
  it('safe return URLs', () => {
    expect(safeReturnTo('/app/search?x=1')).toBe('/app/search?x=1');
    for (const b of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:x', '', null]) expect(safeReturnTo(b)).toBe('/app');
  });
  it('stripe signatures', () => {
    const t = 1_700_000_000; const p = '{"a":1}';
    const sig = crypto.createHmac('sha256', 'whsec_x').update(`${t}.${p}`).digest('hex');
    expect(verifyStripeSignature(p, `t=${t},v1=${sig}`, 'whsec_x', 300, t)).toBe(true);
    expect(verifyStripeSignature(p + ' ', `t=${t},v1=${sig}`, 'whsec_x', 300, t)).toBe(false);
    expect(verifyStripeSignature(p, `t=${t},v1=${sig}`, 'whsec_x', 300, t + 301)).toBe(false);
  });
});

describe('pitch generator', () => {
  it('uses only provided facts and contains no invented numbers', () => {
    const t = generatePitch({ name: 'Acme Towing', categoryName: 'Towing', category: 'towing', city: 'Toledo', state: 'OH', opportunityDetails: [{ code: 'no_website_listed', label: 'No website listed', kind: 'gap' }], suggestion: { service: 'Website development' } },
      { kind: 'cold_email', tone: 'friendly', senderName: 'Sam', senderBusiness: 'Sam Sites', service: 'websites', pricing: '', offer: '', sellingPoints: '', useAi: false });
    expect(t).toContain('Acme Towing');
    expect(t).toMatch(/stranded|tow/i);
    expect(t).not.toMatch(/\d+%/);
  });
});
