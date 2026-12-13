# DEVELOPMENT_STATUS

_Last updated: 2026-12-13 13:10 ET — redesign shipped, code pushed to GitHub._

## Product decisions (from the owner, this session)
- **Target list = cold-call prospects only.** Import keeps businesses with a valid US phone number and **no website listed** (`npm run data:import`, i.e. `--cold-call`). Businesses with websites are excluded. ~7% of OSM businesses qualify: MI 5,558, OH 3,929, about 140k nationwide (est.).
- **Nationwide (all 50 states + DC)**, not regional.
- **Three tiers:** Free $0 (3 leads/day) · **Pro $19.99/mo, marked "Best value"** · Business $29.99/mo (Pro + hourly website re-checks + priority support). Business is intentionally the slightly worse-value decoy.
- **Redesign done (2026-12-13)** with 21st.dev references (Payments Table component for the results table; Linear hero section for layout only, not copied). New system: Inter + JetBrains Mono, neutral hairline palette, ink-black primary actions, green kept for brand/positive signals, segmented search bar, grouped sidebar with free-plan meter, right-side floating lead drawer, monogram avatars, segmented score meter, rebuilt homepage + pricing. All `data-testid`s and accessible labels kept.

## Done and verified
| Area | Status |
|---|---|
| Postgres schema + migrations (001–005), Supabase RLS migration | ✅ applied to local dev/test/e2e DBs |
| OSM extractor (pyosmium) + importer (normalize, dedupe, conflicts, outdated flags, admin-locked fields, deactivation, scoring) | ✅ tested on fixture; real MI/OH extracts downloaded (data/processed) |
| GitHub Action: all-states extract → `data` branch | ✅ committed to repo by owner; **not yet run** |
| Geo search (earthdistance index, local gazetteer, ZIP centroids, all US state names/abbrevs) | ✅ |
| Free-lead entitlements (atomic `unlock_lead`, race-safe, blocked attempts not counted, timezone reset) | ✅ |
| Billing: simulated checkout + real Stripe (test mode) code, webhooks (signature + idempotency), portal, 3 plans, plan switching | ✅ simulated tested; Stripe untested (no keys) |
| Auth: local email/password, verification, reset, sessions, account deletion; Supabase Auth bridge | ✅ local tested; Supabase untested (no project) |
| Website checker (SSRF-safe, robots.txt, timeouts, size caps) | ✅ unit tested; live sites unreachable from the build sandbox |
| Scoring, pitches (template), CRM, lists, pipeline, exports (CSV-injection-safe), admin dashboard | ✅ |
| All required pages (public, app, admin) | ✅ redesigned (shared tokens/primitives cascade to every page) |
| Docs: README, docs/CREDENTIALS.md, docs/DEPLOYMENT.md, docs/COSTS.md, docs/SECURITY.md, docs/DATA_SOURCES.md, .env.example, Dockerfile, docker-compose.yml, render.yaml | ✅ |

## Tests (last full run: 2026-12-13, after the redesign)
- Vitest unit + integration: **46/46 passed**
- Playwright e2e (desktop + mobile): **11/11 passed** (one tab-order regression found during the redesign and fixed: search fields keep Industry → Keyword → Radius → Location order).
- Real data loaded in local `leadfinder` DB: **MI 5,736 + OH 4,026 = 9,762 cold-call leads** (all have a phone, none list a website), from the Geofabrik extracts in `data/processed` (2026-12-12).
- Before/after screenshots: `docs/screenshots/redesign/` (after) and `node scripts/compare-shots.mjs <dir>` to regenerate against a server on :8791.

## Remaining work (in order)
1. **Nationwide Action:** owner re-ran it on 2026-12-13; when the `data` branch appears: `git fetch origin data && git worktree add /tmp/lfdata origin/data && npm run data:import -- /tmp/lfdata/processed/*.ndjson.gz`.
2. Stripe test keys + Supabase project (see docs/CREDENTIALS.md) — app works fully without them.
3. Optional: simplify website-analysis UI now that the list is no-website businesses.
4. Optional: dark-mode screenshot pass (tokens are defined; not visually re-checked after the redesign).

## Genuine blockers / owner actions
- GitHub: fixed 2026-12-13 (Claude GitHub App given access to LeadFinder-Ai). Pushes work.
- Stripe and Supabase accounts don't exist yet (see docs/CREDENTIALS.md). The app works fully without them.
- Legal review of Privacy, Terms and AUP before launch (marked as drafts in the app).
- No deploys and no live payments without owner approval (enforced: `sk_live` keys refused unless `ALLOW_LIVE_PAYMENTS=yes`).

## Environment notes for the next session
- Local Postgres: `npm run db:dev` (embedded-postgres; data dir must be owned by the `postgres` user, e.g. `/var/lib/lfpg/data`). DBs: `leadfinder` (real data), `leadfinder_test` (vitest), `leadfinder_e2e` (fixture), `leadfinder_screens` (fictional screenshot data).
- Playwright uses the system Chrome (`channel: 'chrome'`); browser downloads were blocked.
- download.geofabrik.de and overpass-api.de were still blocked in the 2026-12-13 session even with "Any website" enabled (setting likely applies to new chats only). Data arrives through the GitHub Action.
- Run the e2e server with `RATE_LIMIT_MULTIPLIER=50` (test-only; refused in production).

## Update 2026-12-13: Supabase + free Render test site
- Supabase loaded via `load-database.yml` (michigan-ohio): MI 5,736 + OH 4,026 = 9,762 leads.
- Owner approved a free Render test deploy. `render.yaml` now uses `plan: free` and simulated checkout only, with no Stripe keys.
- The DB link is built from `DBPASSWORD` + `DB_USER` + `DB_HOST` (`server/db-url.ts`) when `DATABASE_URL` isn't set.
- Free plan sleeps after 15 min idle. Emails are logged to the DB, not sent, so password reset emails won't arrive yet.
- Nationwide load (`load-database.yml` → nationwide) uses `scripts/import-budget.ts`. It imports states largest-population first and skips any state that would push the DB past 420 MB (Supabase free = 500 MB). The run summary lists the loaded and skipped states.
