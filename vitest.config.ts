import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    env: { DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:54329/leadfinder_test', NODE_ENV: 'test', APP_URL: 'http://localhost:8787', ADMIN_EMAILS: 'admin@test.local', STRIPE_WEBHOOK_SECRET: 'whsec_test_secret' },
    fileParallelism: false, testTimeout: 30000, hookTimeout: 60000,
  },
});
