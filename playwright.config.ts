import { defineConfig, devices } from '@playwright/test';
// E2E runs against a server started with the e2e database (fictional fixture data only):
//   DATABASE_URL=.../leadfinder_e2e ADMIN_EMAILS=admin@e2e.test npx tsx server/index.ts
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: { baseURL: process.env.E2E_BASE_URL || 'http://localhost:8787', channel: 'chrome', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } }, grepInvert: /@mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' }, grep: /@mobile/ },
  ],
});
