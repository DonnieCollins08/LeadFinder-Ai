# External credentials: exactly what to get and where to paste it

Nothing below is needed to run or test locally. Put values in `.env` (local/VPS) or your host's environment-variable settings (Render etc.). Never commit `.env`.

## 1. Stripe (test mode first). Needed for real checkout.
1. Create an account at https://dashboard.stripe.com and keep the **Test mode** toggle ON.
2. **Products → Add product** "LeadFinder Pro", recurring **$19.99 / month**. Copy the price ID → `STRIPE_PRICE_ID_PRO=price_...`
3. Add product "LeadFinder Business", recurring **$29.99 / month** → `STRIPE_PRICE_ID_BUSINESS=price_...`
4. **Developers → API keys → Secret key** (`sk_test_...`) → `STRIPE_SECRET_KEY`
5. **Developers → Webhooks → Add endpoint**: URL `https://YOUR_DOMAIN/api/billing/webhook`, events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Copy the **Signing secret** → `STRIPE_WEBHOOK_SECRET`
6. **Settings → Billing → Customer portal**: enable it, allow cancel and switching between the two prices.

Live keys (`sk_live_...`) are refused unless `ALLOW_LIVE_PAYMENTS=yes` is also set. Only set that after the owner approves going live.

## 2. Database. Pick one.
- **Supabase**: create a project → **Project Settings → Database → Connection string → URI (Session pooler)** → `DATABASE_URL`. Then run `npm run db:migrate:supabase`. Free tier (500 MB) fits a few states; **nationwide needs Pro ($25/mo, 8 GB)**.
- **Self-hosted Postgres** (docker-compose on a VPS): set `POSTGRES_PASSWORD` in `.env`; `DATABASE_URL` is set for you.

## 3. Supabase Auth (optional; built-in email/password auth works without it)
`AUTH_PROVIDER=supabase`, `SUPABASE_URL` and `SUPABASE_ANON_KEY` from **Project Settings → API**. Legacy projects using HS256 also need `SUPABASE_JWT_SECRET`. In **Authentication → URL configuration**, set Site URL to `APP_URL`.

## 4. Email delivery (recommended for production)
Create a Resend account (https://resend.com), verify your domain, create an API key → `RESEND_API_KEY`, set `EMAIL_FROM`. Without it, emails are only logged.

## 5. Always set in production
`APP_URL` (https URL), `SESSION_SECRET` (`openssl rand -hex 32`), `ADMIN_EMAILS` (your email), `NODE_ENV=production`, `REQUIRE_EMAIL_VERIFICATION=true`.

## Optional
- `BRAVE_SEARCH_API_KEY`: enables the verified "No website found" status (paid API; check current pricing first).
- `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL`: optional pitch rewriting. Templates work without it.
