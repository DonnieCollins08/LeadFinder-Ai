import 'node:process';
import { databaseUrlFromEnv } from './db-url';
const env = process.env;
function bool(v: string | undefined, d = false) { return v === undefined ? d : ['1', 'true', 'yes'].includes(v.toLowerCase()); }

export const config = {
  appName: env.APP_NAME || 'LeadFinder AI',
  appUrl: (env.APP_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:8787').replace(/\/$/, ''),
  port: Number(env.PORT || 8787),
  nodeEnv: env.NODE_ENV || 'development',
  databaseUrl: databaseUrlFromEnv(env),
  sessionSecret: env.SESSION_SECRET || 'dev-only-insecure-secret-change-me',
  freeDailyLeads: Number(env.FREE_DAILY_LEADS || 3),
  proPriceCents: 1999,
  proPriceLabel: '$19.99',
  plans: {
    pro: { name: 'Pro', cents: 1999, label: '$19.99', priceId: env.STRIPE_PRICE_ID_PRO || env.STRIPE_PRICE_ID || '' },
    business: { name: 'Business', cents: 2999, label: '$29.99', priceId: env.STRIPE_PRICE_ID_BUSINESS || '' },
  } as Record<'pro' | 'business', { name: string; cents: number; label: string; priceId: string }>,
  // Billing: "stripe" when STRIPE_SECRET_KEY is set, otherwise "simulated" (dev/test only).
  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  stripePriceId: env.STRIPE_PRICE_ID || '',
  allowSimulatedBilling: bool(env.ALLOW_SIMULATED_BILLING, (env.NODE_ENV || 'development') !== 'production'),
  // Auth: "local" (built-in email+password) or "supabase".
  authProvider: (env.AUTH_PROVIDER || 'local') as 'local' | 'supabase',
  supabaseUrl: env.SUPABASE_URL || '',
  supabaseAnonKey: env.SUPABASE_ANON_KEY || '',
  supabaseJwtSecret: env.SUPABASE_JWT_SECRET || '',
  // Email delivery: dev logs emails to the outbound_emails table; RESEND_API_KEY sends real mail.
  resendApiKey: env.RESEND_API_KEY || '',
  emailFrom: env.EMAIL_FROM || 'LeadFinder AI <no-reply@example.com>',
  requireEmailVerification: bool(env.REQUIRE_EMAIL_VERIFICATION, false),
  // Optional AI pitch writer (OpenAI-compatible or Anthropic). Never required.
  aiProvider: env.AI_PROVIDER || '',
  aiApiKey: env.AI_API_KEY || '',
  aiModel: env.AI_MODEL || '',
  // Optional licensed web-search provider for "no website found" verification.
  braveSearchKey: env.BRAVE_SEARCH_API_KEY || '',
  websiteCheckAllowPrivate: bool(env.WEBSITE_CHECK_ALLOW_PRIVATE, false), // tests only
  // Cold-call product: hide businesses where we've found a working website. On by default in production.
  coldCallOnly: bool(env.COLD_CALL_ONLY, (env.NODE_ENV || 'development') === 'production'),
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
};

export function billingMode(): 'stripe' | 'simulated' | 'disabled' {
  if (config.stripeSecretKey) return 'stripe';
  return config.allowSimulatedBilling ? 'simulated' : 'disabled';
}

export function assertSafeConfig() {
  if (config.nodeEnv === 'production') {
    if (config.sessionSecret.startsWith('dev-only')) throw new Error('SESSION_SECRET must be set in production');
    if (Number(env.RATE_LIMIT_MULTIPLIER || 1) > 1) throw new Error('RATE_LIMIT_MULTIPLIER is for test environments only');
    if (config.stripeSecretKey.startsWith('sk_live') && env.ALLOW_LIVE_PAYMENTS !== 'yes')
      throw new Error('Live Stripe key detected. Set ALLOW_LIVE_PAYMENTS=yes only after the owner approves live payments.');
  }
}
