# Security overview

| Threat | Protection |
|---|---|
| SQL injection | All queries parameterized (`pg`); dynamic SQL only uses whitelisted identifiers |
| XSS | React escaping; strict CSP (`script-src 'self'`, no inline scripts); no `dangerouslySetInnerHTML` |
| CSRF | SameSite=Lax httpOnly session cookie + required `X-Requested-With` header + Origin check on writes |
| SSRF (website checker) | http/https only, ports 80/443, DNS resolved and validated at connect time (blocks private, loopback, link-local, CGNAT, metadata; defeats DNS rebinding), redirects re-validated (max 5), 8 s timeouts, 1.5 MB cap, robots.txt |
| Auth bypass / session theft | scrypt password hashes, 256-bit random session tokens stored hashed, 30-day expiry, max 5 sessions/account, password change signs out other devices |
| Account enumeration | Identical responses for register (existing email), login failures and password reset; constant-time password checks |
| Subscription / free-lead bypass | Entitlements computed server-side from DB + webhook state; atomic `unlock_lead` with a row lock and unique constraints; client-sent plan/usage values ignored (tested) |
| Locked lead data leakage | Contact fields and addresses never serialized for locked leads (tested via direct API calls) |
| Webhook forgery / replays | Stripe signature verification (HMAC, 5-min tolerance), event-id idempotency, live-mode events refused unless approved |
| Open redirects | `safeReturnTo` allows only same-site relative paths (tested) |
| CSV injection | Cells starting with = + - @ tab CR are prefixed with `'` |
| Abuse / DoS | Per-minute token buckets per user/IP, max 6 concurrent requests per account, abuse events logged with hashed IPs |
| Admin | Explicit role check on every admin route; audit log for corrections, role changes and billing syncs |
| Secrets | Server-only env vars; `.env` git-ignored; production refuses the default session secret, test-only flags and unapproved live Stripe keys |
| Row-level security | Supabase RLS migration denies anon/authenticated access to other users' rows and all business data |

Known limits: rate limits are in-memory (use a shared store with multiple instances); no 2FA yet; legal policies need review.
