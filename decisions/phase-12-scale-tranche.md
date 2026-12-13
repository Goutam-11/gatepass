# Phase 12 — the first scaling tranche

**Objective:** remove the costs that make the app expensive to scale *before* the traffic arrives, and make
the system debuggable while doing it. Four changes, each chosen because it is cheap now and expensive
later: a request log, an edge cache for the catalogue, an idempotency key on booking, and one round trip
instead of two on every list page.

Starting point: `5a5d7a2`. 684 tests, deployed, protected `main`.

## Implemented

| Change | Red → green | Why it first |
| --- | --- | --- |
| **Request log** — one JSON line per request, `cf-ray` as the correlation id | `320dc62` → `d7b527d` | Without it, none of the other three can be measured, and a 409 currently leaves no trace at all |
| **Cache headers + Worker cache** — public reads `public, s-maxage=30`, per-user and writes `private, no-store` | `766fe1d` → `772d52b`, then `88edcac` → `227c23e` → `c0748aa` | The catalogue is read-mostly and identical for everybody: the single biggest DB-load win available |
| **`Idempotency-Key` on booking** — optional, replayed with the original row | `a80ac85` → `7bca220` | A double-click currently books twice; at any real traffic that is a support queue |
| **One-wait pages** — count and page fetched together, clamp on arrival | `df49689` → `c98bffd` (events), `32f7d18` → `bfca496` (bookings) | Every list page was paying two sequential Neon round trips |

Merged as PR #5 (`6b62370`), deployed as `8e456fd8-c853-4e97-97e8-5d48083ff9cd`.

## Issues

**1. The log line was almost `/login` forever.** Express restores `req.baseUrl` while an error unwinds out
of a router, and — by design — every domain refusal here is thrown by the service and answered by the error
middleware. So the one class of request worth logging most arrived with the mount prefix already stripped:
`route: "/login"` instead of `/api/auth/login`, and every 4xx in the system would have collapsed into a
handful of ambiguous names. Snapshotting at `res.writeHead` did not help (Express lets Node flush headers
itself, so it is never called for a JSON body) and snapshotting at `res.end` did not either, because by then
the router has returned. The fix records the mount on the request when the router is mounted
(`mountRouter`), which survives the unwind; the `res.end` snapshot stays as the fast path for responses that
never throw.

**2. The agreed cache header is not two directives.** `s-maxage` disables `stale-while-revalidate` (RFC 9111
gives `s-maxage` proxy-revalidate semantics, and Cloudflare's cache-control reference says so), and the
Worker Cache API ignores SWR on `put`/`match` regardless. So the 30-second shared TTL is what actually
holds, and the header keeps both tokens because that is what was agreed and what a browser-facing proxy may
honour. Recorded in the refactor commit rather than quietly dropping the token.

**3. A replay must not spend the limiter's budget, which means the limiter cannot be a blind middleware.**
The booking route's guards became `[replayGuard, rateLimit]`: only a well-formed key with a stored row
short-circuits before `check()`. A malformed key is not a replay — it cannot be, nothing can store it — so
it is charged and then refused, consistent with an invalid ticket count. The existing "charges an attempt
even when the ticket count is invalid" spec still passes, which is the check that the exemption did not
widen.

**4. The race is the index, not a lock.** Two retries with the same key both miss the lookup and both run
the booking CTE; the unique index lets exactly one win, and because the decrement and the insert are one
statement the loser's seat decrement rolls back with its refused insert. The service catches `23505`
structurally (the repo already does this for `P2002`), re-reads by `(user_id, key)` and returns that row as
the replay. Without the single-statement CTE this would have needed a compensating write; with it, the
database does the work.

**5. One test encoded the old read order.** `reads the page from the query` asserted that the *first* read
of `/api/bookings/me` was the clamped window. That was true only while the count came first. The spec now
asserts the page the caller receives (unchanged) and leaves the ordering assertion to the service spec that
owns it — stated in its own `test:` commit, per the repository's rule that a wrong spec is fixed in a
`test:` commit and named as such.

**6. Three agents on one branch, and the shared index bit once.** A red commit swept another agent's staged
booking specs; it was rebuilt from content with only its own paths, and the only casualty was a commit sha
being rewritten before it was ever pushed (`89224ae` → `d7b527d`). Every later commit wrapped `git add` and
`git commit` in a single `flock`. The environment makes this sharper than usual: each shell invocation gets
its own `/tmp`, so a message file written in one call is invisible to the next — the message has to be
written and used in the same invocation.

**7. The cache was invisible until a header said so — and the docs promised before measuring.** `caches` does
not exist in the test environment, so the router resolves `globalThis.caches?.default` and runs uncached and
the specs inject a fake; the *real* Cache API could only be judged from the deployment, and at first it
could not be judged at all: a hit and a miss looked identical, and client-side `time_total` was dominated by
the network and by which colo answered (the `cf-ray` bounced between SIN and CDG during the check).

`x-gatepass-cache: hit | miss | bypass | off` was added afterwards, red spec first, and it settles the
platform question the docs had only implied. Cloudflare documents functional cache operations for Workers
on **custom domains** and stops short of `*.workers.dev`; the deployment reports `hit` there, so the
in-Worker cache does work on this host, and a token-carrying request reports `bypass`. It also caught its own
bug on the way: headers set after `send` never reach the client.

## Decisions

- **Log everything interesting, sample only the boring.** Writes, refusals and reads over 500 ms are always
  logged; only 2xx GETs are thinned. Sampling that can hide a 409 is worse than no sampling.
- **`cf-ray` over a minted request id.** It already exists on every request, it is what the dashboard shows,
  and it is what a support reply can ask a user for.
- **The route pattern, never the path.** Fifty thousand event ids must not fragment every later query.
- **`private, no-store` is set ahead of `authenticate`**, so a 401 on a console route cannot be stored by a
  shared cache either.
- **Auth-bearing requests bypass the Worker cache entirely** rather than relying on `Vary: Authorization`,
  which is the safer mechanism for a cache key we control.
- **Idempotency is opt-in.** The header is optional and its absence is exactly today's behaviour, so a
  client that does not know about it cannot regress.
- **A replay returns the stored row, not a remembered response** — including a booking cancelled since. The
  row is the truth.
- **Pagination asks twice only when it must.** The clamp is not worth a round trip on every request; an
  out-of-range page is.
- **Speed over staleness on the catalogue, never on money.** A 30-second-old seat count on a list is fine
  because the booking form re-reads and the server enforces the truth; a stale price or booking never
  happens, because writes and per-user reads are not cached.

## Verification

- **739 tests green** — 427 API across 31 files, 312 web across 35 — both `tsc --noEmit` clean, CI green on
  PR #5 before the merge.
- **Deployed** and checked live: `cache-control: public, s-maxage=30, stale-while-revalidate=60` on
  `/api/events`, `private, no-store` on `/api/events/mine` (even as a 401).
- **Idempotency proven end to end** against the deployment: two `POST /api/events/:id/book` with the same
  `Idempotency-Key` moved the seat count **once** (400 → 399), the second answered `idempotent-replay: true`
  with the same booking id, one booking row existed under that key, and the cancel restored the catalogue to
  400 — left exactly as found.
- **The migration landed before the code**, as the expand step: 5 migrations applied, `migrate status` clean,
  the seven pre-existing rows untouched and NULL.

## Next

- **The integration suite** remains the one gap. Everything above is proven by unit specs against fakes
  plus live probes; the parallel-booking claim still rests on the phase-6 live matrix.
- **`count(*) OVER()`** if the two statements ever become the cost — one statement is available, at the price
  of a second filter implementation.
- **A `db` query count on the log line** (Prisma extension), which would make the cache hit rate visible
  from logs alone.
- **A streaming alert** on 5xx rate and cron failure; today the log is queryable but nothing watches it.
