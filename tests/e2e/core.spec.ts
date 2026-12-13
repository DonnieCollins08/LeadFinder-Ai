import { test, expect, type Page } from '@playwright/test';

const uid = () => `e2e_${Date.now()}_${Math.floor(Math.random() * 1e6)}@e2e.test`;
async function register(page: Page, email = uid()) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-strong-password-123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create free account' }).click();
  await expect(page).toHaveURL(/\/app\/search/);
  return email;
}
async function search(page: Page) {
  await page.goto('/app/search?location=Toledo&radius=100');
  await expect(page.getByTestId('result-row').first()).toBeVisible();
}
async function unlockRow(page: Page, i: number) {
  await page.getByTestId('result-row').nth(i).click();
  const panel = page.getByTestId('lead-detail');
  await expect(panel).toBeVisible();
  return panel;
}

test('homepage, demo and CTAs work', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find your next customer. Stop wasting hours looking for them.');
  await expect(page.getByText('Get 3 free leads every day. Upgrade to unlimited prospect access for $19.99/month.')).toBeVisible();
  await page.getByLabel('Opportunity', { exact: true }).selectOption('no_website_found');
  await expect(page.getByTestId('demo').getByText('Harbor Light Towing (Demo)')).toBeVisible();
  await page.getByTestId('cta-upgrade').click();
  await expect(page).toHaveURL(/\/pricing/);
  await expect(page.getByText('$19.99').first()).toBeVisible();
  await page.goto('/');
  await page.getByTestId('cta-free').click();
  await expect(page).toHaveURL(/\/register/);
});

test('all public pages render without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  for (const p of ['/', '/features', '/demo', '/pricing', '/faq', '/contact', '/login', '/register', '/privacy', '/terms', '/acceptable-use', '/data-sources', '/forgot-password']) {
    await page.goto(p);
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('free plan: 3 unlocks, 4th shows limit with working upgrade link, context preserved through checkout', async ({ page }) => {
  await register(page);
  await search(page);
  await expect(page.getByTestId('usage-pill')).toHaveAttribute('aria-label', '3 of 3 free leads left today');
  for (let i = 0; i < 3; i++) {
    const panel = await unlockRow(page, i);
    await panel.getByTestId('unlock-button').click();
    await expect(panel.getByRole('region', { name: 'Contact details' })).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await expect(page.getByTestId('usage-pill')).toHaveAttribute('aria-label', '0 of 3 free leads left today');
  // Results still browsable; 4th lead locked with a non-dismissible limit state.
  await expect(page.getByTestId('result-row').nth(3)).toBeVisible();
  const panel = await unlockRow(page, 3);
  const limit = panel.getByTestId('limit-reached');
  await expect(limit).toBeVisible();
  await expect(limit).toContainText('$19.99/month');
  await expect(panel.getByTestId('unlock-button')).toHaveCount(0);
  const searchUrl = new URL(page.url());
  await limit.getByTestId('upgrade-limit_state').click();
  await expect(page).toHaveURL(/\/pricing\?returnTo=/);
  expect(decodeURIComponent(new URL(page.url()).searchParams.get('returnTo')!)).toContain('location=Toledo');
  await page.getByTestId('checkout-button').click();
  await expect(page).toHaveURL(/\/checkout\/test\/sim_cs_/);
  await expect(page.getByText('Test checkout: no real payment is taken')).toBeVisible();
  await page.getByTestId('sim-pay').click();
  await expect(page.getByRole('heading', { name: "You're on Pro" })).toBeVisible({ timeout: 10000 });
  await page.getByTestId('return-to-search').click();
  await expect(page).toHaveURL(new RegExp('location=Toledo'));
  expect(new URL(page.url()).searchParams.get('radius')).toBe(searchUrl.searchParams.get('radius'));
  await expect(page.getByText('Pro · unlimited')).toBeVisible();
  // The lead they were trying to open is reopened automatically, now unlocked.
  const p4 = page.getByTestId('lead-detail');
  await expect(p4.getByRole('region', { name: 'Contact details' })).toBeVisible();
  await expect(p4.getByRole('region', { name: 'Website analysis' })).toBeVisible();
});

test('Pro: save prospect, notes, pipeline, pitch and CSV export', async ({ page }) => {
  await register(page);
  await page.goto('/pricing');
  await page.getByTestId('checkout-button').click();
  await page.getByTestId('sim-pay').click();
  await expect(page.getByRole('heading', { name: "You're on Pro" })).toBeVisible();
  await search(page);
  const panel = await unlockRow(page, 0);
  await panel.getByRole('button', { name: 'Save prospect' }).click();
  await expect(panel.getByRole('button', { name: 'Saved' })).toBeVisible();
  await panel.getByRole('link', { name: 'Add notes' }).click();
  await page.getByLabel('New note').fill('Owner prefers calls after 3pm');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Owner prefers calls after 3pm')).toBeVisible();
  await page.getByLabel('Status').selectOption('interested');
  await expect(page.getByText('Updated').first()).toBeVisible();
  await page.goto('/app/pipeline');
  await expect(page.getByRole('region', { name: 'Interested' }).locator('a')).toHaveCount(1);
  const card = page.getByRole('region', { name: 'Interested' }).locator('select');
  await card.selectOption('proposal');
  await expect(page.getByRole('region', { name: 'Proposal sent' }).locator('a')).toHaveCount(1);
  await page.goto('/app/pitches');
  await page.getByLabel('Prospect').selectOption({ index: 1 });
  await page.getByLabel('Your service').fill('mobile-friendly websites');
  await page.getByRole('button', { name: 'Generate' }).click();
  await expect(page.getByLabel('Generated pitch')).toHaveValue(/Subject:/);
  await page.goto('/app/saved');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
});

test('free users see upgrade gates on Pro features', async ({ page }) => {
  await register(page);
  for (const p of ['/app/pitches', '/app/history', '/app/exports']) {
    await page.goto(p);
    await expect(page.getByTestId('pro-gate')).toBeVisible();
    await expect(page.getByTestId('pro-gate').getByRole('link', { name: 'Upgrade to Pro' })).toHaveAttribute('href', /\/pricing\?returnTo=/);
  }
});

test('auth: logout, login, unauthenticated redirect and password reset', async ({ page, request }) => {
  const email = await register(page);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await page.goto('/app/saved');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fapp%2Fsaved/);
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If an account exists');
  const mail = await (await request.get(`/api/dev/mailbox?to=${encodeURIComponent(email)}`)).json();
  const link = mail.emails.find((m: any) => m.subject.includes('Reset')).body.match(/http\S+/)[0];
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByLabel('New password').fill('another-strong-pass-9');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('another-strong-pass-9');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('empty results offer to broaden and invalid location explains', async ({ page }) => {
  await register(page);
  await page.goto('/app/search?location=Toledo&radius=5&category=roofer');
  await expect(page.getByText('No matching businesses')).toBeVisible();
  await page.getByRole('button', { name: 'Expand to 10 miles' }).click();
  await expect(page).toHaveURL(/radius=10/);
  await page.goto('/app/search?location=Atlantis');
  await expect(page.getByText(/couldn't find "Atlantis"/)).toBeVisible();
});

test('admin pages are restricted', async ({ page }) => {
  await register(page);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/app$/);
  const r = await page.request.get('/api/admin/overview');
  expect(r.status()).toBe(403);
});

test('keyboard: sentence search is operable without a mouse', async ({ page }) => {
  await register(page);
  await page.goto('/app/search');
  await page.getByLabel('Industry').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('City, state or ZIP')).toBeFocused();
  await page.keyboard.type('Toledo');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('result-row').first()).toBeVisible();
});

test('mobile: search, unlock and limit state work @mobile', async ({ page }) => {
  await register(page);
  await page.goto('/app/search?location=Toledo&radius=100');
  const cards = page.getByTestId('results-cards').getByRole('button');
  await expect(cards.first()).toBeVisible();
  for (let i = 0; i < 3; i++) { await cards.nth(i).click(); await page.getByTestId('unlock-button').click(); await expect(page.getByRole('region', { name: 'Contact details' })).toBeVisible(); await page.keyboard.press('Escape'); }
  await cards.nth(3).click();
  const limit = page.getByTestId('lead-detail').getByTestId('limit-reached');
  await expect(limit).toBeVisible();
  await page.screenshot({ path: 'test-results/mobile-limit.png' });
  await limit.getByTestId('upgrade-limit_state').click();
  await expect(page).toHaveURL(/\/pricing\?returnTo=/);
});

test('pricing shows three plans with Pro marked best value, and Business checkout works', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.getByTestId('plan-pro')).toContainText('Best value');
  await expect(page.getByTestId('plan-pro')).toContainText('$19.99');
  await expect(page.getByTestId('plan-business')).toContainText('$29.99');
  await expect(page.getByRole('heading', { name: 'Free', exact: true })).toBeVisible();
  await register(page);
  await page.goto('/pricing');
  await page.getByTestId('checkout-business').click();
  await expect(page.getByRole('heading', { name: 'Subscribe to LeadFinder Business' })).toBeVisible();
  await page.getByTestId('sim-pay').click();
  await expect(page.getByRole('heading', { name: "You're on Business" })).toBeVisible();
});
