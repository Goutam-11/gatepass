# Phase 4b — Rate limiting

**Objective:** close Phase 4 by making the auth endpoints resistant to credential stuffing and registration flooding, without adding a dependency that the platform cannot enforce.

## Implemented

Sixteen commits from `limiter-crafter`, then a replacement in this phase. The port and the middleware survived; the enforcement mechanism did not.

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Fixed-window memory limiter | `ba7f5c5` | `7e82bc3` | `bb96fb3` |
| Client key fallback chain | `37adab2` | `e71d5dc` | `1c39a1d` |
| Middleware contract | `fa5e2d1` | `3551e67` | `3a7e6a5` |
| Cloudflare binding adapter | `7fac3ff` | `8f74802` | `345077f` |
| Route-level limits | `9001e14` | `3f26e86` | `8ce5829` |

Files: `lib/rateLimit.ts` (port, memory adapter, middleware, client-IP), `lib/cloudflareRateLimiter.ts`, `lib/postgresRateLimiter.ts`, `lib/rateLimitCounter.ts`, migrations `20261211134909_rate_limit_windows`.

Behaviour: `register 5/60 s`, `login 10/60 s`, keyed per client. `429` with `{ error: { code: "RATE_LIMITED", message } }` and `Retry-After: 60`. **Fails open** — if the limiter itself errors, the request proceeds and the failure is logged, because a broken counter must not become an outage.

## Issues

**The Cloudflare Rate Limiting binding was inert, and only production showed it.**

Deployed with `REGISTER_LIMITER` at 5 per 60 s per IP, seven registrations in a row all returned `201`. The obvious suspects were run down in order:

1. *Maybe the Worker isn't passing the bindings.* A temporary diagnostic in the adapter logged `{"key":"2409:40d4:…","outcome":{"success":true},"hasBinding":true}` — the binding existed, received the real client IP, and answered `success`.
2. *Maybe the `namespace_id` must be an integer.* Changing it to `1001` made `wrangler deploy` **fail** with `"ratelimits[0]" bindings must have a string "namespace_id" field`, so the earlier deploys had been correct and the Worker was still running the previous version.
3. *Maybe the counters are per-colo and merge slowly.* The docs do say limits are "approximate and apply separately in each Cloudflare location" and that "counts update in the background". So the burst was repeated as **60 parallel registrations** against a limit of 5 — 60 × `201`. The limit was then lowered to **1** and three sequential requests still all passed.

Conclusion: on this deployment the binding never refuses. A limiter that silently allows everything is worse than none, because it looks like protection.

**Resolution: count in Postgres.** The API already treats the database as the source of truth and already performs its critical writes as single statements, so the limiter follows the same rule:

```sql
INSERT INTO rate_limit_windows (bucket, window_start, hits)
VALUES ($1, $2, 1)
ON CONFLICT (bucket, window_start)
DO UPDATE SET hits = rate_limit_windows.hits + 1
RETURNING hits
```

One statement both increments and returns the count, so two concurrent requests cannot both read "under the limit". The window is a 60-second bucket derived from the clock, which makes the boundaries deterministic and testable.

Trade-offs accepted, explicitly:

- **One database round trip on every login and registration.** Acceptable: those routes already hash a password and write a row.
- **Rows accumulate**, one per client per window. They are tiny, and the table is indexed on `window_start` for a periodic prune. Pruning is not yet scheduled — recorded as an open item rather than pretended away.
- **Not free of the database's availability**, hence fail-open.

## Decisions

- **D29 amended:** fixed window in Postgres, not the Cloudflare binding. The binding adapter stays in the tree, explicitly marked *not wired*, because it is the documented Cloudflare path and its tests describe the contract we would return to if enforcement starts working.
- **Fail open, not closed.** A limiter that turns a database hiccup into a total login outage trades a small risk (abuse during an incident) for a large one (nobody can sign in).
- **Keyed by client IP**, preferring `CF-Connecting-IP`, then `req.ip`, then the literal `unknown` — so an unidentifiable client shares one bucket instead of bypassing the limiter.
- **`Retry-After` is a fixed 60 s.** The port exposes `check(key)`, so the middleware cannot know how much of the window remains; both budgets are 60-second windows.

## Verification

Against the live Worker, eight registrations from one client inside a minute:

```
#1–#7  HTTP 201
#8     HTTP 429  retry-after: 60
       {"error":{"code":"RATE_LIMITED","message":"Too many registration attempts. Try again in a minute."}}
```

Suite: **123 tests, 17 files**; `tsc --noEmit` clean. Unit tests cover the window boundaries, per-key independence, scope isolation, and the fail-open path; the route tests drive two different client IPs through real HTTP to prove the budgets are separate.
