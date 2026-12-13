// Captures marketing + QA screenshots from the running app (fictional screenshot dataset).
import { chromium, devices } from '@playwright/test';
const BASE = process.env.BASE || 'http://localhost:8790';
const b = await chromium.launch({ channel: 'chrome' });
async function user(ctx, pro) {
  const p = await ctx.newPage();
  const h = { 'x-requested-with': 'leadfinder', origin: BASE };
  await p.request.post(`${BASE}/api/auth/register`, { headers: h, data: { email: `shot_${Date.now()}_${Math.random()}@demo.test`, password: 'a-strong-password-1', timezone: 'America/New_York', acceptTerms: true } });
  if (pro) { const co = await (await p.request.post(`${BASE}/api/billing/checkout`, { headers: h, data: {} })).json(); await p.request.post(`${BASE}/api/billing/simulated/${co.url.split('/').pop()}/complete`, { headers: h, data: { outcome: 'success' } }); }
  return { p, h };
}
const search = '/app/search?location=Sampleton%2C%20OH&radius=25';
for (const theme of ['light']) {
  // Free user: search with 1 lead used
  let ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  let { p } = await user(ctx, false);
  await p.goto(BASE + search); await p.getByTestId('result-row').first().waitFor();
  await p.getByTestId('result-row').first().click(); await p.getByTestId('unlock-button').click(); await p.getByRole('region', { name: 'Contact details' }).waitFor(); await p.keyboard.press('Escape');
  await p.waitForTimeout(3500); await p.screenshot({ path: 'web/public/screens/search.png' });
  for (const i of [1, 2]) { await p.getByTestId('result-row').nth(i).click(); await p.getByTestId('unlock-button').click(); await p.getByRole('region', { name: 'Contact details' }).waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  await p.getByTestId('result-row').nth(4).click(); await p.getByTestId('lead-detail').getByTestId('limit-reached').waitFor(); await p.waitForTimeout(3500);
  await p.screenshot({ path: 'web/public/screens/limit.png' });
  await ctx.close();
  // Pro user: lead detail + pipeline
  ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  ({ p } = await user(ctx, true));
  await p.goto(BASE + search); await p.getByTestId('result-row').first().waitFor();
  const rows = p.getByTestId('result-row');
  const n = await rows.count();
  for (let i = 0; i < Math.min(n, 7); i++) {
    await rows.nth(i).click(); await p.getByRole('region', { name: 'Contact details' }).waitFor();
    await p.getByRole('button', { name: 'Save prospect' }).click(); await p.getByRole('button', { name: 'Saved' }).waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  }
  await p.waitForTimeout(3500);
  const target = p.getByTestId('result-row').filter({ hasText: 'Maple & Main' });
  await target.click(); await p.getByRole('region', { name: 'Website analysis' }).waitFor(); await p.waitForTimeout(500);
  await p.screenshot({ path: 'web/public/screens/lead.png' });
  await p.keyboard.press('Escape');
  const pros = await (await p.request.get(`${BASE}/api/prospects`)).json();
  const stages = ['interested', 'contacted', 'meeting', 'proposal', 'follow_up', 'closed_won', 'contacted'];
  for (const [i, pr] of pros.prospects.entries()) await p.request.patch(`${BASE}/api/prospects/${pr.id}`, { headers: { 'x-requested-with': 'leadfinder', origin: BASE }, data: { status: stages[i % stages.length], estimatedValue: [1200, 900, 2500, 1800, 600, 3200, 750][i % 7], followUpAt: i % 3 === 0 ? '2026-12-16' : null } });
  await p.goto(BASE + '/app/pipeline'); await p.waitForTimeout(800);
  await p.screenshot({ path: 'web/public/screens/pipeline.png' });
  await p.goto(BASE + '/app'); await p.waitForTimeout(800);
  await p.screenshot({ path: 'docs/screenshots/dashboard-desktop.png' });
  await p.goto(BASE + '/pricing'); await p.waitForTimeout(500); await p.screenshot({ path: 'docs/screenshots/pricing-desktop.png', fullPage: true });
  await ctx.close();
}
// Responsive QA screenshots
for (const [name, opts] of [['tablet', { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1 }], ['mobile', { ...devices['Pixel 7'] }]]) {
  const ctx = await b.newContext(opts); const { p } = await user(ctx, false);
  for (const [n2, path] of [['home', '/'], ['pricing', '/pricing'], ['search', search], ['dashboard', '/app']]) { await p.goto(BASE + path); await p.waitForTimeout(700); await p.screenshot({ path: `docs/screenshots/${n2}-${name}.png`, fullPage: n2 !== 'search' }); }
  await ctx.close();
}
// Dark mode sample
{ const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' }); const { p } = await user(ctx, true); await p.goto(BASE + search); await p.getByTestId('result-row').first().waitFor(); await p.screenshot({ path: 'docs/screenshots/search-dark.png' }); await ctx.close(); }
// Open Graph image 1200x630
{ const ctx = await b.newContext({ viewport: { width: 1200, height: 630 } }); const p = await ctx.newPage(); await p.goto(BASE + '/');
  await p.setContent(`<html><body style="margin:0;font-family:'Public Sans Variable',system-ui;background:#F7F8F6;color:#18212B;display:flex;flex-direction:column;justify-content:center;padding:72px;height:630px;box-sizing:border-box">
  <div style="display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600"><svg viewBox="0 0 32 32" width="48" height="48"><rect width="32" height="32" rx="7" fill="#0B6E4F"/><path d="M16 6c-4.4 0-8 3.4-8 7.8C8 19.6 16 26 16 26s8-6.4 8-12.2C24 9.4 20.4 6 16 6z" fill="#fff"/><circle cx="16" cy="13.6" r="3.2" fill="#0B6E4F"/></svg>LeadFinder AI</div>
  <div style="font-size:64px;font-weight:700;letter-spacing:-0.03em;line-height:1.05;margin-top:36px;max-width:980px">Find your next customer. Stop wasting hours looking for them.</div>
  <div style="font-size:28px;margin-top:28px;color:#5B6670">3 free leads every day · Unlimited for $19.99/month</div></body></html>`);
  await p.screenshot({ path: 'web/public/og-image.png' }); await ctx.close(); }
await b.close();
console.log('screens done');
