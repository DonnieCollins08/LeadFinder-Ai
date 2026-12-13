# Deployment guide (beginner-friendly)

> Nothing has been deployed. Live payments are off. Do these steps only when you're ready.

## Choose a setup

| Setup | Monthly cost | Good for |
|---|---|---|
| **A. One VPS with Docker** (Hetzner, DigitalOcean…) | ≈ $7–15 | Nationwide data at the lowest cost. You handle updates and backups. |
| **B. Render web service + Supabase Pro** | ≈ $7 + $25 | Managed and simple. Nationwide fits in Supabase Pro's 8 GB. |
| **C. Render free + Supabase free** | $0 | Demos / a few states only. Free services sleep, and 500 MB holds roughly 2–4 states. |

Prices checked December 2026. See `docs/COSTS.md`.

## A. VPS with Docker (recommended for nationwide)
1. Create an Ubuntu server with **4 GB RAM** and ≥ 40 GB disk. Point your domain's A record at it.
2. Install Docker: `curl -fsSL https://get.docker.com | sh`
3. `git clone https://github.com/DonnieCollins08/leadfinder-ai && cd leadfinder-ai`
4. `cp .env.example .env`, then fill in `APP_URL`, `SESSION_SECRET`, `POSTGRES_PASSWORD`, `ADMIN_EMAILS` and the Stripe test keys (see `docs/CREDENTIALS.md`). Set `NODE_ENV=production` and `REQUIRE_EMAIL_VERIFICATION=true`.
5. `docker compose up -d --build`
6. `docker compose exec app npx tsx scripts/migrate.ts`
7. Load data: `git fetch origin data && git worktree add ../data data`, then `docker compose cp ../data/processed app:/app/data` and `docker compose exec app npx tsx ingest/import.ts --cold-call /app/data/*.ndjson.gz`
8. Add HTTPS with Caddy: `apt install caddy`, then put `yourdomain.com { reverse_proxy localhost:8787 }` in `/etc/caddy/Caddyfile` and run `systemctl reload caddy`.
9. Backups: `docker compose exec db pg_dump -U postgres leadfinder | gzip > backup.sql.gz` (cron it nightly and copy off-server).
10. Monthly refresh: the GitHub Action republishes the `data` branch on the 3rd of each month. Re-run step 7.
11. Website checks: `docker compose exec app npx tsx scripts/check-websites.ts --limit 2000` (cron nightly).

## B. Render + Supabase
1. Supabase: create a project and copy the connection string (see CREDENTIALS.md).
2. Render: **New → Blueprint**, pick this repo (it reads `render.yaml`), then fill in the env vars it asks for.
3. Migrations run automatically on start. For Supabase row-level security, run `DATABASE_URL=... npm run db:migrate:supabase` once from your computer.
4. Import data from your computer: `DATABASE_URL=<supabase url> npm run data:import -- ../data/processed/*.ndjson.gz`

## After deploying
- Stripe webhook endpoint → `https://yourdomain.com/api/billing/webhook` (test mode).
- Sign up with your `ADMIN_EMAILS` address to get the Admin dashboard.
- Test the whole flow with Stripe test card `4242 4242 4242 4242`.
- Get legal review of Privacy, Terms and AUP (marked as drafts in the app).
- Going live requires your explicit go-ahead: switch to live keys and set `ALLOW_LIVE_PAYMENTS=yes`.
