# Operating costs (checked December 2026; re-check before launch)

## Per-subscriber payment fees (Stripe, US cards)
Card processing 2.9% + 30¢ per payment, plus Stripe Billing 0.7% (pay-as-you-go).
| Plan | Price | Stripe fees | You keep |
|---|---|---|---|
| Pro | $19.99 | ≈ $1.02 | ≈ $18.97 |
| Business | $29.99 | ≈ $1.38 | ≈ $28.61 |
Disputes cost $15 each.

## Data size
Cold-call targets only (phone listed, no website): MI 5,558, OH 3,929, about 140,000 nationwide (estimated from MI/OH ratios). At roughly 1.5 KB per business including indexes, that's about 200–300 MB, which **fits Supabase's free 500 MB**.

## Infrastructure
| Item | Free option | Paid when needed |
|---|---|---|
| Database | Supabase Free (500 MB; pauses after 1 week inactive) | Supabase Pro $25/mo (8 GB, backups) |
| App hosting | Render Free (sleeps after 15 min idle; slow first load) | Render Starter ≈ $7/mo, or a VPS ≈ $5–10/mo |
| Data refresh | GitHub Actions (free for private repo within monthly minutes) | none |
| Email | dev log only | Resend free tier, then paid |
| AI pitches | not needed (templates) | optional, per-token |

## Estimates by customer count (assumes 20% of customers pay, all on Pro)
| Customers | Paying | Revenue/mo | Infra/mo | Stripe/mo | Net/mo |
|---|---|---|---|---|---|
| 10 | 2 | $40 | $0 | $2 | ≈ $38 |
| 100 | 20 | $400 | $7–32 | $20 | ≈ $350 |
| 1,000 | 200 | $4,000 | $32–60 | $204 | ≈ $3,750 |
| 10,000 | 2,000 | $40,000 | $100–300 | $2,040 | ≈ $37,700 |
Free users cost almost nothing (searches hit our own database). Upgrade from free hosting once paying customers exist, so the app doesn't sleep.
