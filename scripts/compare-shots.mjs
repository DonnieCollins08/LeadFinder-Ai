// Before/after QA screenshots against the real-data server. Usage: node scripts/compare-shots.mjs <outDir>
import { chromium, devices } from '@playwright/test';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8791';
const out = process.argv[2] || 'shots';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
const h = { 'x-requested-with': 'leadfinder', origin: BASE };
const search = '/app/search?location=Detroit%2C%20MI&radius=10';
const rowsFor = (p, dev) => dev === 'phone' ? p.getByTestId('results-cards').getByRole('button') : p.getByTestId('result-row');
for (const [dev, opts] of [['desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }], ['phone', { ...devices['Pixel 7'] }]]) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  for (const [n, path] of [['home', '/'], ['pricing', '/pricing'], ['login', '/login']]) {
    await p.goto(BASE + path); await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/${n}-${dev}.png`, fullPage: n !== 'login' });
  }
  await p.request.post(`${BASE}/api/auth/register`, { headers: h, data: { email: `shot_${Date.now()}@demo.test`, password: 'a-strong-password-1', timezone: 'America/Detroit', acceptTerms: true } });
  await p.goto(BASE + search); await rowsFor(p, dev).first().waitFor(); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/search-${dev}.png` });
  await rowsFor(p, dev).first().click(); await p.getByTestId('unlock-button').click();
  await p.getByRole('region', { name: 'Contact details' }).waitFor(); await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/lead-${dev}.png` });
  await p.keyboard.press('Escape');
  for (const i of [1, 2]) { await rowsFor(p, dev).nth(i).click(); await p.getByTestId('unlock-button').click(); await p.getByRole('region', { name: 'Contact details' }).waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  await rowsFor(p, dev).nth(4).click(); await p.getByTestId('lead-detail').getByTestId('limit-reached').waitFor(); await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/limit-${dev}.png` });
  await p.goto(BASE + '/app'); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/dashboard-${dev}.png` });
  await ctx.close();
}
await b.close();
console.log('saved to', out);
