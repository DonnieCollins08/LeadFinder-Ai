# LeadFinder AI

Prospecting SaaS for freelancers, agencies and local-service sellers. Search real US businesses, see evidence-based sales opportunities (no website listed, no HTTPS, not mobile-friendly, no online booking…), unlock contact details, draft outreach and track deals in a built-in CRM.

- **Free**: 3 lead unlocks per day (server-enforced, resets at midnight in the user's timezone)
- **Pro**: $19.99/month, unlimited (marked *Best value*)
- **Business**: $29.99/month, Pro + hourly website re-checks + priority support

The product name is configurable with `APP_NAME`.

## What's in the box

| Area | Where |
|---|---|
| API server (Hono on Node 22) | `server/` |
| Web app (React 19, Vite, Tailwind v4, Radix/shadcn-style UI) | `web/src/` |
| Database migrations (PostgreSQL 15+ / Supabase) | `migrations/`, `migrations/supabase/` |
| OpenStreetMap ingestion (pyosmium extractor + Node importer) | `ingest/`, `.github/workflows/osm-extract.yml` |
| Website checker (SSRF-safe) and background job | `server/services/website-check.ts`, `scripts/check-websites.ts` |
| Tests: unit + integration (Vitest), end-to-end (Playwright) | `tests/` |
| Deployment: Dockerfile, docker-compose (VPS), render.yaml | repo root |
| Docs | `docs/`, `DEVELOPMENT_STATUS.md` |

## Run it locally (no accounts needed)

```bash
npm install
pip install osmium            # only needed to build extracts locally
npm run db:dev                # starts a local PostgreSQL on port 54329 (leave running)
npm run db:migrate            # in a second terminal
cp .env.example .env          # optional; defaults work for local dev
npm run build                 # builds the web app
npm run dev                   # http://localhost:8787
```

Without Stripe keys, checkout uses a clearly labelled **simulated test checkout**, so the full free → limit → upgrade → Pro flow works end to end. Verification and reset emails appear at `GET /api/dev/mailbox` (disabled in production).

### Load business data

```bash
# Option A: from the GitHub Action output (data branch)
git fetch origin data && git worktree add ../lf-data data
npm run data:import -- ../lf-data/processed/*.ndjson.gz

# Option B: build an extract yourself from a Geofabrik .osm.pbf
python ingest/extract_osm_pois.py ohio-latest.osm.pbf data/processed/OH.ndjson.gz OH
npm run data:import -- data/processed/OH.ndjson.gz
```

Imports are idempotent: re-running updates changed records, deactivates ones that disappeared from OSM, keeps admin corrections, dedupes and rescores.

### Tests

```bash
npm test                     # unit + integration against the leadfinder_test database
# e2e: start a server on the e2e DB (fictional fixture data only), then:
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/leadfinder_e2e RATE_LIMIT_MULTIPLIER=50 npm run dev &
npm run test:e2e
```

## Key design decisions

- **Real data only.** Businesses come from OpenStreetMap (ODbL). Nothing is generated. Missing data shows "Unavailable" or "Unverified". "No website listed in source" is never presented as proof that no website exists. The verified "No website found" status needs a website check or a licensed search provider.
- **Deterministic scoring.** The 0–100 opportunity score is rule-based, and every point is explained (`server/services/scoring.ts`). No AI calls are needed for search.
- **Server-side entitlements.** Free-lead counting is an atomic Postgres function (`unlock_lead`). Duplicate tabs, races and client tampering can't exceed 3/day. Blocked attempts are never counted.
- **One billing path.** Stripe webhooks and the simulated checkout both go through `applySubscription`, so entitlement syncing is tested the same way in both modes.
- **Search queries our own database.** It uses a geo index (cube/earthdistance) plus a local gazetteer of OSM places and ZIP centroids, so there are no per-search external API calls.

See `docs/` for deployment, credentials, costs, security and data licensing.
