# DEVELOPMENT_STATUS

_Last updated: 2026-12-13, handoff to a new chat._

## Product decisions (from the owner, this session)
- **Target list = cold-call prospects only.** Import keeps businesses with a valid US phone number and **no website listed** (`npm run data:import`, i.e. `--cold-call`). Businesses with websites are excluded. ~7% of OSM businesses qualify: MI 5,558, OH 3,929, about 140k nationwide (est.).
- **Nationwide (all 50 states + DC)**, not regional.
- **Three tiers:** Free $0 (3 leads/day) · **Pro $19.99/mo, marked "Best value"** · Business $29.99/mo (Pro + hourly website re-checks + priority support). Business is intentionally the slightly worse-value decoy.
- **The visual redesign will be done with 21st.dev components** in the next chat. A first in-house redesign attempt was reverted, and the UI is back to the last fully tested version.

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
| All required pages (public, app, admin) | ✅ functional; **visual polish pending (21st.dev)** |
| Docs: README, docs/CREDENTIALS.md, docs/DEPLOYMENT.md, docs/COSTS.md, docs/SECURITY.md, docs/DATA_SOURCES.md, .env.example, Dockerfile, docker-compose.yml, render.yaml | ✅ |

## Tests (last full run on this exact UI version)
- Vitest unit + integration: **46/46 passed**
- Playwright e2e (desktop + mobile): **11/11 passed**, covering registration, login, logout, password reset, 3 unlocks, the 4th blocked with a working upgrade link, search context preserved through checkout, Pro and Business checkout, CRM, pipeline, pitches, CSV export, Pro gates, admin restriction, empty and invalid searches, keyboard use, mobile limit flow.
- Bugs found by tests and fixed: unlock race (ambiguous column), stale index.html after rebuild, mobile horizontal overflow, overlapping mobile cards, Pro views missing from pitch list.
- Since that run, only the cold-call import flag and docs changed. Re-run `npm test` and the e2e suite after the redesign.

## Remaining work (in order)
1. **Owner:** run the nationwide Action (Actions → "OSM business extract (all US states)" → Run workflow).
2. Import: `git fetch origin data`, then `npm run data:import -- <path>/processed/*.ndjson.gz` (cold-call filter is on by default). The MI/OH import into the dev DB was paused by the owner and has not run.
3. **Redesign with 21st.dev** (needs the 21st plugin API key; see the chat). Keep all `data-testid` and accessible labels so the e2e tests still pass.
4. Since the list is now no-website businesses, consider simplifying the UI: website-analysis features matter less (they stay for future use).
5. Retake screenshots (`node scripts/screens.mjs` against the fictional `leadfinder_screens` DB) after the redesign.
6. Push to GitHub from the new chat (this session's git proxy cached a "no access" result).

## Genuine blockers / owner actions
- GitHub pushes from this session return 403 (stale access cache). The repo exists and the owner has push rights. A new chat should work.
- Stripe and Supabase accounts don't exist yet (see docs/CREDENTIALS.md). The app works fully without them.
- Legal review of Privacy, Terms and AUP before launch (marked as drafts in the app).
- No deploys and no live payments without owner approval (enforced: `sk_live` keys refused unless `ALLOW_LIVE_PAYMENTS=yes`).

## Environment notes for the next session
- Local Postgres: `npm run db:dev` (embedded-postgres; data dir must be owned by the `postgres` user, e.g. `/var/lib/lfpg/data`). DBs: `leadfinder` (real data), `leadfinder_test` (vitest), `leadfinder_e2e` (fixture), `leadfinder_screens` (fictional screenshot data).
- Playwright uses the system Chrome (`channel: 'chrome'`); browser downloads were blocked.
- download.geofabrik.de, overpass-api.de and supabase.co are blocked from the sandbox; data arrives through the GitHub Action.
- Run the e2e server with `RATE_LIMIT_MULTIPLIER=50` (test-only; refused in production).
