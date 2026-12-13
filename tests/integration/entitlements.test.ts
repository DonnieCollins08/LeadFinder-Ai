import { beforeAll, describe, expect, it } from 'vitest';
import { Client, businessIds, newUser, pool, resetDb } from './helpers';

beforeAll(() => resetDb());

describe('free plan: 3 leads per day, enforced on the server', () => {
  it('unlocks 3, blocks the 4th with a working upgrade link, and does not count blocked attempts', async () => {
    const c = await newUser();
    const ids = await businessIds();
    expect(ids.length).toBeGreaterThanOrEqual(5);
    let me = await c.get('/api/auth/me');
    expect(me.json.entitlement).toMatchObject({ plan: 'free', usedToday: 0, remainingToday: 3, state: 'free_available' });

    for (let i = 0; i < 3; i++) {
      const r = await c.post(`/api/businesses/${ids[i]}/unlock`, { returnTo: '/app/search?location=Toledo' });
      expect(r.status).toBe(200);
      expect(r.json.status).toBe('unlocked');
      expect(r.json.entitlement.usedToday).toBe(i + 1);
    }
    const fourth = await c.post(`/api/businesses/${ids[3]}/unlock`, { returnTo: '/app/search?location=Toledo' });
    expect(fourth.status).toBe(403);
    expect(fourth.json.error).toBe('daily_limit_reached');
    expect(fourth.json.upgradeUrl).toBe('/pricing?returnTo=%2Fapp%2Fsearch%3Flocation%3DToledo');
    expect(fourth.json.message).toContain('$19.99');
    // Repeat the blocked attempt: still 3 used, nothing new recorded.
    await c.post(`/api/businesses/${ids[3]}/unlock`, {});
    me = await c.get('/api/auth/me');
    expect(me.json.entitlement).toMatchObject({ usedToday: 3, remainingToday: 0, state: 'free_exhausted' });
    const n = await pool.query(`select count(*)::int n from lead_unlocks l join users u on u.id=l.user_id where u.email=$1`, [me.json.user.email]);
    expect(n.rows[0].n).toBe(3);
  });

  it('re-opening an already unlocked lead is free, today or later', async () => {
    const c = await newUser();
    const [a] = await businessIds();
    expect((await c.post(`/api/businesses/${a}/unlock`)).json.status).toBe('unlocked');
    expect((await c.post(`/api/businesses/${a}/unlock`)).json.status).toBe('already');
    expect((await c.get('/api/auth/me')).json.entitlement.usedToday).toBe(1);
  });

  it('concurrent unlock attempts (duplicate tabs / races) never exceed 3', async () => {
    const c = await newUser();
    const ids = await businessIds();
    const results = await Promise.all(ids.slice(0, 5).map((id) => c.post(`/api/businesses/${id}/unlock`)));
    expect(results.filter((r) => r.status === 200).length).toBe(3);
    expect(results.filter((r) => r.status === 403).length).toBe(2);
    expect((await c.get('/api/auth/me')).json.entitlement.usedToday).toBe(3);
  });

  it('concurrent unlocks of the SAME lead count once', async () => {
    const c = await newUser();
    const [a] = await businessIds();
    const rs = await Promise.all(Array.from({ length: 6 }, () => c.post(`/api/businesses/${a}/unlock`)));
    expect(rs.filter((r) => r.status !== 200).map((r) => r.text)).toEqual([]);
    expect((await c.get('/api/auth/me')).json.entitlement.usedToday).toBe(1);
  });

  it('locked lead details never leak contact data, even via direct API calls', async () => {
    const c = await newUser();
    const ids = await businessIds();
    const withPhone = (await pool.query(`select id, phone, name from businesses where phone is not null and duplicate_of is null limit 1`)).rows[0];
    const d = await c.get(`/api/businesses/${withPhone.id}`);
    expect(d.status).toBe(200);
    expect(d.json.business.locked).toBe(true);
    expect(JSON.stringify(d.json)).not.toContain(withPhone.phone.slice(2));
    expect(d.json.business.phone).toBeUndefined();
    expect(d.json.business.has.phone).toBe(true);
    const s = await c.get('/api/search?location=Toledo,%20MI&radius=50');
    expect(JSON.stringify(s.json.results)).not.toContain(withPhone.phone.slice(2));
    // Business names stay hidden until unlocked, so a locked lead can't just be looked up.
    expect(JSON.stringify(d.json)).not.toContain(withPhone.name);
    for (const r of s.json.results.filter((x: any) => x.locked)) { expect(r.nameHidden).toBe(true); expect(r.name).toContain('name hidden'); }
    const un = await c.post(`/api/businesses/${withPhone.id}/unlock`);
    expect(un.json.business?.name ?? (await c.get(`/api/businesses/${withPhone.id}`)).json.business.name).toBe(withPhone.name);
    void ids;
  });

  it('ignores client-side manipulation of plan/usage values', async () => {
    const c = await newUser();
    const ids = await businessIds();
    for (const id of ids.slice(0, 3)) await c.post(`/api/businesses/${id}/unlock`, { plan: 'pro', usedToday: 0, isPro: true });
    const r = await c.req('POST', `/api/businesses/${ids[3]}/unlock`, { plan: 'pro' }, { 'x-plan': 'pro', cookie: c.cookie + '; plan=pro' });
    expect(r.status).toBe(403);
    expect((await c.post('/api/exports', { scope: 'saved', isPro: true })).status).toBe(402);
  });

  it('daily allowance resets in the user timezone', async () => {
    const c = await newUser();
    const ids = await businessIds();
    for (const id of ids.slice(0, 3)) await c.post(`/api/businesses/${id}/unlock`);
    expect((await c.post(`/api/businesses/${ids[3]}/unlock`)).status).toBe(403);
    const me = (await c.get('/api/auth/me')).json;
    expect(new Date(me.entitlement.resetsAt).getTime()).toBeGreaterThan(Date.now());
    // Simulate the clock passing midnight: move today's usage to yesterday.
    await pool.query(`update lead_usage_periods set period_date = period_date - 1 where user_id=$1`, [me.user.id]);
    await pool.query(`update lead_unlocks set period_date = period_date - 1 where user_id=$1`, [me.user.id]);
    const after = await c.post(`/api/businesses/${ids[3]}/unlock`);
    expect(after.status).toBe(200);
    expect(after.json.entitlement.usedToday).toBe(1);
  });

  it('unauthenticated visitors cannot search or unlock real leads', async () => {
    const anon = new Client();
    expect((await anon.get('/api/search?location=Toledo')).status).toBe(401);
    expect((await anon.post(`/api/businesses/1/unlock`)).status).toBe(401);
    expect((await anon.get('/api/demo/search')).json.fictional).toBe(true);
  });
});

describe('Pro upgrade via (simulated) checkout', () => {
  it('upgrade from the limit state unlocks everything and syncs entitlement', async () => {
    const c = await newUser();
    const ids = await businessIds();
    for (const id of ids.slice(0, 3)) await c.post(`/api/businesses/${id}/unlock`);
    expect((await c.post(`/api/businesses/${ids[3]}/unlock`)).status).toBe(403);
    expect((await c.post('/api/businesses/' + ids[3] + '/pitch', { kind: 'cold_email' })).status).toBe(402);
    const co = await c.post('/api/billing/checkout', { returnTo: '/app/search?location=Toledo' });
    expect(co.status).toBe(200);
    expect(co.json.url).toMatch(/^\/checkout\/test\/sim_cs_/);
    const sid = co.json.url.split('/').pop();
    const declined = await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'card_declined' });
    expect(declined.status).toBe(402);
    expect((await c.get('/api/auth/me')).json.entitlement.isPro).toBe(false);
    const done = await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'success' });
    expect(done.status).toBe(200);
    expect(done.json.returnTo).toBe('/app/search?location=Toledo');
    expect(done.json.entitlement).toMatchObject({ isPro: true, plan: 'pro', remainingToday: null });
    for (const id of ids) expect((await c.post(`/api/businesses/${id}/unlock`)).status).toBe(200);
    const pitch = await c.post(`/api/businesses/${ids[0]}/pitch`, { kind: 'cold_email', tone: 'friendly', senderName: 'Sam', service: 'websites' });
    expect(pitch.status).toBe(200);
    expect(pitch.json.text).toContain('Subject:');
    const csv = await c.post('/api/exports', { scope: 'selection', businessIds: ids.slice(0, 2) });
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    const pay = await c.get('/api/billing/status');
    expect(pay.json.payments[0]).toMatchObject({ amount_cents: 1999, status: 'paid' });
  });

  it('failed renewal / cancellation drop the user back to the free plan', async () => {
    const c = await newUser();
    const sid = (await c.post('/api/billing/checkout', {})).json.url.split('/').pop();
    await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'success' });
    expect((await c.post('/api/billing/simulated/manage', { action: 'cancel' })).json.entitlement.isPro).toBe(true); // keeps access until period end
    expect((await c.post('/api/billing/simulated/manage', { action: 'fail_renewal' })).json.entitlement).toMatchObject({ isPro: false, state: 'past_due' });
    expect((await c.post('/api/billing/simulated/manage', { action: 'resume' })).json.entitlement.isPro).toBe(true);
    expect((await c.post('/api/billing/simulated/manage', { action: 'expire' })).json.entitlement.isPro).toBe(false);
  });

  it('open redirects are rejected in upgrade return URLs', async () => {
    const c = await newUser();
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      const co = await c.post('/api/billing/checkout', { returnTo: bad });
      const sid = co.json.url.split('/').pop();
      const done = await c.post(`/api/billing/simulated/${sid}/complete`, { outcome: 'success' });
      expect(done.json.returnTo).toBe('/app');
      await c.post('/api/billing/simulated/manage', { action: 'expire' });
    }
  });
});
