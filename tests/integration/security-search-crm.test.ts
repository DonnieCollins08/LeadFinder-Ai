import crypto from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { Client, app, businessIds, newUser, pool, resetDb } from './helpers';

beforeAll(() => resetDb());

async function proUser() {
  const c = await newUser();
  const sid = (await c.post('/api/billing/checkout', {})).json.url.split('/').pop();
  await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'success' });
  return c;
}

describe('search engine', () => {
  it('finds businesses by city + radius using the local gazetteer and sorts by distance', async () => {
    const c = await proUser();
    const r = await c.get('/api/search?location=Toledo,%20MI&radius=10&sort=distance');
    expect(r.status).toBe(200);
    expect(r.json.center.label).toBe('Toledo, MI');
    const names = r.json.results.map((x: any) => x.name);
    expect(names).toContain('Fixture Towing Test Co');
    expect(names).not.toContain('Fixture Plumbing Test'); // Detroit, ~55 mi away
    const d = r.json.results.map((x: any) => x.distanceMi);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    for (const x of r.json.results) expect(x.distanceMi).toBeLessThanOrEqual(10);
  });
  it('radius is accurate (Detroit fixtures appear only beyond ~50 mi)', async () => {
    const c = await proUser();
    const near = await c.get('/api/search?location=Toledo&radius=40');
    const far = await c.get('/api/search?location=Toledo&radius=60');
    expect(near.json.results.some((x: any) => x.city === null && x.name.includes('Plumbing'))).toBe(false);
    expect(far.json.results.some((x: any) => x.name.includes('Plumbing'))).toBe(true);
  });
  it('filters by industry, keyword, website status, contact method and opportunity', async () => {
    const c = await proUser();
    expect((await c.get('/api/search?location=Toledo&radius=100&category=towing')).json.results.map((x: any) => x.name)).toEqual(['Fixture Towing Test Co']);
    expect((await c.get('/api/search?location=Toledo&radius=100&keyword=tow')).json.results[0].name).toBe('Fixture Towing Test Co');
    const phone = (await c.get('/api/search?location=Toledo&radius=100&contact=phone')).json.results;
    expect(phone.every((x: any) => x.has.phone)).toBe(true);
    const opp = (await c.get('/api/search?location=Toledo&radius=100&opportunity=recently_opened')).json.results;
    expect(opp.map((x: any) => x.name)).toEqual(['Fixture Plumbing Test']);
    const ws = (await c.get('/api/search?location=Toledo&radius=100&websiteStatus=verified')).json;
    expect(ws.total).toBe(0);
  });
  it('empty results suggest broadening and never invent businesses', async () => {
    const c = await proUser();
    const r = await c.get('/api/search?location=Toledo&radius=5&category=roofer');
    expect(r.json.total).toBe(0);
    expect(r.json.results).toEqual([]);
    expect(r.json.suggestions).toContain('expand_radius:10');
    expect(r.json.suggestions).toContain('broaden_industry');
  });
  it('rejects invalid input and unknown locations clearly', async () => {
    const c = await proUser();
    expect((await c.get('/api/search?radius=9999')).status).toBe(400);
    expect((await c.get('/api/search?zip=abc')).status).toBe(400);
    const r = await c.get('/api/search?location=Atlantis,%20ZZ');
    expect(r.json.notice).toMatch(/couldn't find/);
    expect(r.json.results).toEqual([]);
  });
  it('duplicates are hidden from results', async () => {
    const c = await proUser();
    const r = await c.get('/api/search?location=Detroit&radius=5');
    expect(r.json.results.filter((x: any) => x.name === 'Fixture Plumbing Test').length).toBe(1);
  });
});

describe('security', () => {
  it('blocks cross-site state-changing requests (CSRF)', async () => {
    const c = await newUser();
    const [a] = await businessIds();
    expect((await c.req('POST', `/api/businesses/${a}/unlock`, {}, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await c.req('POST', `/api/businesses/${a}/unlock`, {}, { 'x-requested-with': '' })).status).toBe(403);
  });
  it('isolates CRM data between customers', async () => {
    const a = await newUser(); const b = await newUser();
    const [id] = await businessIds();
    await a.post(`/api/businesses/${id}/unlock`);
    const saved = await a.post('/api/prospects', { businessId: id });
    expect(saved.status).toBe(200);
    await a.post(`/api/prospects/${saved.json.id}/notes`, { body: 'secret note' });
    expect((await b.get(`/api/prospects/${saved.json.id}`)).status).toBe(404);
    expect((await b.patch(`/api/prospects/${saved.json.id}`, { status: 'contacted' })).status).toBe(404);
    expect((await b.post(`/api/prospects/${saved.json.id}/notes`, { body: 'x' })).status).toBe(404);
    expect((await b.get('/api/prospects')).json.prospects).toEqual([]);
    const list = await a.post('/api/lists', { name: 'Mine' });
    expect((await b.post(`/api/lists/${list.json.list.id}/members`, { prospectId: saved.json.id })).status).toBe(404);
  });
  it('restricts admin routes to administrators', async () => {
    const u = await newUser();
    expect((await u.get('/api/admin/overview')).status).toBe(403);
    expect((await new Client().get('/api/admin/overview')).status).toBe(401);
    const admin = await newUser('admin@test.local');
    expect((await admin.get('/api/admin/overview')).status).toBe(200);
    expect((await admin.get('/api/admin/conversion')).json.funnel.registered).toBeGreaterThan(0);
  });
  it('verifies Stripe webhook signatures and processes each event once', async () => {
    const c = await newUser();
    const me = (await c.get('/api/auth/me')).json.user;
    const payload = JSON.stringify({ id: 'evt_test_1', type: 'customer.subscription.updated', livemode: false, data: { object: { id: 'sub_test_1', customer: 'cus_1', status: 'active', cancel_at_period_end: false, metadata: { user_id: me.id }, items: { data: [{ price: { id: 'price_1' }, current_period_start: Math.floor(Date.now() / 1000), current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] } } } });
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', 'whsec_test_secret').update(`${t}.${payload}`).digest('hex');
    const send = (s: string) => app.fetch(new Request('http://localhost:8787/api/billing/webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': s, 'content-type': 'application/json' } }));
    expect((await send(`t=${t},v1=deadbeef`)).status).toBe(400);
    expect((await send(`t=${t - 1000},v1=${sig}`)).status).toBe(400);
    const ok = await send(`t=${t},v1=${sig}`);
    expect(ok.status).toBe(200);
    expect((await (await send(`t=${t},v1=${sig}`)).json()).duplicate).toBe(true);
    expect((await c.get('/api/auth/me')).json.entitlement.isPro).toBe(true);
  });
  it('does not reveal whether an email is registered', async () => {
    const email = `enum_${Date.now()}@test.local`;
    await newUser(email);
    const again = await new Client().post('/api/auth/register', { email, password: 'whatever-password-1', acceptTerms: true });
    expect(again.status).toBe(200);
    expect(again.json.loggedIn).toBe(false);
    const f1 = await new Client().post('/api/auth/forgot-password', { email });
    const f2 = await new Client().post('/api/auth/forgot-password', { email: 'nobody@test.local' });
    expect(f1.json).toEqual(f2.json);
    const l1 = await new Client().post('/api/auth/login', { email, password: 'wrong-password-123' });
    const l2 = await new Client().post('/api/auth/login', { email: 'nobody@test.local', password: 'wrong-password-123' });
    expect(l1.json).toEqual(l2.json);
  });
  it('password reset works end to end through the dev mailbox', async () => {
    const email = `reset_${Date.now()}@test.local`;
    await newUser(email);
    await new Client().post('/api/auth/forgot-password', { email });
    const mail = (await new Client().get(`/api/dev/mailbox?to=${encodeURIComponent(email)}`)).json.emails[0];
    const token = decodeURIComponent(mail.body.match(/token=([^\s]+)/)[1]);
    const c = new Client();
    expect((await c.post('/api/auth/reset-password', { token, password: 'a-brand-new-password' })).status).toBe(200);
    expect((await c.post('/api/auth/reset-password', { token, password: 'a-brand-new-password' })).status).toBe(400);
    expect((await c.post('/api/auth/login', { email, password: 'a-brand-new-password' })).status).toBe(200);
  });
  it('applies transparent per-minute abuse limits (not monthly limits)', async () => {
    const c = await proUser();
    let limited = 0;
    for (let i = 0; i < 25; i++) if ((await c.get('/api/search?location=Toledo')).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
    const r = await c.get('/api/search?location=Toledo');
    expect(r.json.message).toMatch(/not a monthly limit/);
  });
});

describe('CRM', () => {
  it('saves, moves through the pipeline, notes, follow-ups, contact history and do-not-contact', async () => {
    const c = await proUser();
    const ids = await businessIds();
    const s = await c.post('/api/prospects', { businessId: ids[0] });
    expect((await c.post('/api/prospects', { businessId: ids[0] })).json.duplicate).toBe(true);
    const id = s.json.id;
    expect((await c.patch(`/api/prospects/${id}`, { status: 'interested', estimatedValue: 1500, followUpAt: '2026-12-20', tags: ['hot'] })).status).toBe(200);
    await c.post(`/api/prospects/${id}/contacts`, { channel: 'call', outcome: 'Spoke to owner' });
    await c.post(`/api/prospects/${id}/notes`, { body: 'Wants a quote' });
    const d = (await c.get(`/api/prospects/${id}`)).json;
    expect(d.prospect).toMatchObject({ status: 'interested', estimated_value_cents: 150000, tags: ['hot'] });
    expect(d.notes[0].body).toBe('Wants a quote');
    expect(d.history[0].channel).toBe('call');
    expect(d.events.map((e: any) => e.to_status)).toContain('interested');
    await c.patch(`/api/prospects/${id}`, { doNotContact: true });
    expect((await c.post(`/api/prospects/${id}/contacts`, { channel: 'call' })).status).toBe(400);
    expect((await c.patch(`/api/prospects/${id}`, { status: 'contacted' })).status).toBe(400);
    expect((await c.req('DELETE', `/api/prospects/${id}`)).status).toBe(400);
    const dash = (await c.get('/api/dashboard')).json;
    expect(dash.stats.saved).toBe(1);
  });
  it('free users can save only leads they unlocked', async () => {
    const c = await newUser();
    const ids = await businessIds();
    expect((await c.post('/api/prospects', { businessId: ids[1] })).status).toBe(403);
    await c.post(`/api/businesses/${ids[1]}/unlock`);
    expect((await c.post('/api/prospects', { businessId: ids[1] })).status).toBe(200);
  });
  it('new accounts show zeros, not fabricated analytics', async () => {
    const c = await newUser();
    const d = (await c.get('/api/dashboard')).json;
    expect(d.stats).toMatchObject({ saved: 0, contacted: 0, closed: 0, discovered: 0, searches: 0 });
    expect(d.recentSearches).toEqual([]);
  });
  it('CSV export neutralizes formula injection', async () => {
    const c = await proUser();
    const ids = await businessIds();
    await pool.query(`update businesses set name='=HYPERLINK("http://x","click")' where id=$1`, [ids[2]]);
    const r = await c.post('/api/exports', { scope: 'selection', businessIds: [ids[2]] });
    expect(r.text).toContain(`"'=HYPERLINK(""http://x"",""click"")"`);
    expect(r.text).toContain('OpenStreetMap contributors');
  });
});

describe('nationwide location parsing', () => {
  it('accepts full state names, abbreviations and no-comma input', async () => {
    const c = await newUser();
    for (const loc of ['Detroit, Michigan', 'Detroit MI', 'detroit, mi', 'Detroit, MI 48201']) {
      const r = await c.get(`/api/search?location=${encodeURIComponent(loc)}&radius=5`);
      expect(r.json.center?.label, loc).toBe('Detroit, MI');
    }
  });
  it('explains when a state has not been imported yet', async () => {
    const c = await newUser();
    const r = await c.get('/api/search?location=Austin,%20TX');
    expect(r.json.notice).toMatch(/TX hasn't been imported yet/);
  });
});

describe('three plans', () => {
  it('Business checkout charges $29.99, grants unlimited access, and plans can switch', async () => {
    const c = await newUser();
    const co = await c.post('/api/billing/checkout', { plan: 'business' });
    const sid = co.json.url.split('/').pop();
    expect((await c.get(`/api/billing/checkout/${sid}`)).json).toMatchObject({ price: '$29.99', planName: 'Business' });
    const done = await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'success' });
    expect(done.json.entitlement).toMatchObject({ isPro: true, isBusiness: true, tier: 'business' });
    expect((await c.get('/api/billing/status')).json.payments[0].amount_cents).toBe(2999);
    const sw = await c.post('/api/billing/checkout', { plan: 'pro' });
    expect(sw.json.url).toBe('/app/billing?changed=pro');
    expect((await c.get('/api/auth/me')).json.entitlement).toMatchObject({ tier: 'pro', isBusiness: false, isPro: true });
    expect((await c.post('/api/billing/checkout', { plan: 'pro' })).json.url).toBe('/app/billing?already=1');
  });
  it('rejects unknown plans', async () => {
    const c = await newUser();
    expect((await c.post('/api/billing/checkout', { plan: 'enterprise' })).status).toBe(400);
  });
});
