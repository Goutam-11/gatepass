# Phase 11 — hardening

**Objective:** close the gaps the submission package had written down as open, without adding a
second product to maintain. Concretely: a gate on `main`, a prune for `rate_limit_windows`, equal
password work on both login failure paths, and a real answer to a crawler.

Starting point: `c14537e`. The build was green (633 → then 625 tests after phase 10), deployed, and
its own README listed four open gaps. Three of them were operational rather than functional, which
is exactly the kind of defect that survives a green suite.

## Implemented

| Work | Red → green | Record |
| --- | --- | --- |
| CI on pull requests + branch protection | `feb6d7a`, `5f43edb` (plus the trigger scope change and `docs/CI.md` in the commit that lands this record) | [`docs/CI.md`](../docs/CI.md) |
| Daily prune of `rate_limit_windows` from a Cron Trigger | `1d26be0` (red) → `a455178` → `7214e30` | [`docs/OPERATIONS.md`](../docs/OPERATIONS.md) §6.5, D29 amendment |
| Equal PBKDF2 work for an unknown email | `562ec0a` (red) → `5c9a48d` → `77da6be` | [`docs/API.md`](../docs/API.md) §7.2, D7 amendment |
| The SEO pass (static head, `robots.txt`, sitemap, social card, runtime heads, JSON-LD) | ten red-first pairs, `a717c89` … `8a82b62`, then `63f2e90` and `11caf96` | [`docs/SEO.md`](../docs/SEO.md) |

Three agents worked in parallel on disjoint slices with a `flock` around each `git add && git
commit`; the lead wrote the CI, the records and the README, and pushed in one go.

## Issues

**1. The platform question had two plausible answers and only one of them was honest.** The obvious
prune is Neon's own `pg_cron` — no new code, just SQL. It is available on Neon, and it is the wrong
tool here: jobs only run while the compute is active, and a Free compute that has scaled to zero
misses them. The docs say so directly — "best suited for computes with scale-to-zero disabled"
([Neon `pg_cron` docs](https://neon.com/docs/extensions/pg_cron)). GitHub Actions was the other
candidate: free for a public repository, and a scheduler for one `DELETE` that already has a
scheduler sitting in the same Worker. It would also have put a database credential in a second
system. Cron Triggers are available on every Workers plan — **5 per account on Free**, 1,000 on Paid
([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)) — and a cron
invocation gets 15 minutes of wall time, which is generous for one statement. Decision recorded in
D29.

**2. `wrangler deploy --dry-run` does not validate a cron expression.** The prune agent proved it
by pointing a dry run at a scratch config containing `"crons": ["17 3 * * *", "not a cron"]`: exit
0. So the reviewable evidence for the schedule is not the dry run but (a) the deploy output, which
prints `schedule: 17 3 * * *` only when the trigger is actually attached, (b) `wrangler dev`'s
"Schedule Workers are not automatically triggered" warning, which is gated on the config having
crons, and (c) the local endpoint `GET /cdn-cgi/local/scheduled`. That is in the operations doc,
because a future reader will reach for the dry run first.

**3. The prune's success branch has never run against a live database here.** Neon DNS was down on
this machine during the phase (`db-probe.mjs` failed twice, four minutes apart — the documented
intermittency), so the local `scheduled` invocation exercised the *failure* path and returned
`{"outcome":"ok","noRetry":true}` with a redacted connection error in the log. The success path is
covered by the unit spec (statement, predicate, bound cutoff, returned count) and by the compiled
bundle. This is recorded rather than glossed: the first real proof will be the 03:17 UTC run's line
in Cron Events.

**4. A test cannot measure a timing side channel, and pretending otherwise would be worse than not
testing it.** The classic mistake is asserting milliseconds, which flakes on a loaded machine and
proves nothing about the code. The spec asserts the *work*: one `verifyPassword` call on the
unknown-email path, and identical response bytes on both. The empirical check was done separately
and left out of the suite — fifteen interleaved samples per path, medians 12.65 ms and 12.99 ms,
where before the change the unknown-email path returned in well under a millisecond.

**5. The gate has to be PR-only, and that is a consequence of the commit style.** This repository
commits red before it commits green — 103 commit subjects say `(red)` — so a `push: main` trigger
would paint `main` red during every cycle and teach everyone that red is normal. Within a pull
request that red is the evidence the reviewer is meant to see, and `strict: true` on the protection
means the checks ran against the tree that actually lands. The failed run during this phase
(`49106567369`) was exactly that: the lead pushed while an agent's red commit was on `main`, and CI
reported the missing module before the implementation existed. The check worked; the push order was
wrong, and the lead stopped pushing until the slices were done.

**6. Parallel agents still move a shared tree.** Two agents committed five API specs and fifty-two
web specs while a third was running its gate, so a "baseline is 258" instruction went stale within
minutes. Nothing broke — each agent re-read the totals before reporting and said what had moved —
but the lesson from phase 7 repeats: on a shared branch, counts are a moving target and the only
safe instruction is "do not drop below what is there when you run it".

**7. The SEO pass has a ceiling that no amount of code removes.** Social crawlers do not execute
JavaScript, so an event page's runtime Open Graph tags are correct in the DOM and invisible to
WhatsApp, Slack or X. The package documents that instead of shipping a prerenderer: the site-level
card is what an unfurl gets, and per-event cards need SSR or edge rendering, which is a second build
target for a demo that has no social traffic. The static head is real, though — it is what a
non-JS crawler receives, and it is pinned by specs that read the served file rather than a rendered
DOM.

## Decisions

- **One scheduler, and it is the Worker's own.** Cron Trigger over `pg_cron` and over GitHub
  Actions, for the reasons in Issues 1. The cutoff is 24 h against 60-second windows: absurdly
  generous, and the point is that it can never touch a live window.
- **Fail loud, do not retry.** The cron catches, logs with the connection string redacted, and calls
  `controller.noRetry()`. A database hiccup at 03:17 must not become a retry storm, and a job that
  silently does nothing is worse than one that logs a failure.
- **CI runs what the README tells a reviewer to run.** No bespoke pipeline, no matrix, no coverage
  gate that would need its own tooling (D24's coverage line remains unbuilt — see Issues). It needs
  no secrets, which is what lets a fork's pull request get the full check.
- **`main` is protected against its owner too.** `enforce_admins: true`, force pushes and deletion
  refused, required checks `verify` and `docs`. A solo repository with no gate is a repository where
  the last commit is suspicious.
- **Login timing is equalised, not proven constant.** Same work, same response; the 10/min/IP limit
  bounds whatever signal remains. A dummy-hash pass is the standard defence and it is enough here.
- **The dead code went with its tests.** Deleting 23 specs is not something to do quietly; the
  commit says which file and why, and the report keeps the arithmetic visible.
- **SEO is split by what the platform allows.** Static head for everything that does not run
  JavaScript; runtime head for everything that does. The sitemap is static with the nine real event
  ids and a documented regeneration command, because a dynamic `/sitemap.xml` route would widen
  `run_worker_first` beyond `/api/*` for a file that changes once a seed.

## Verification

- **682 tests green** — 372 API across 29 files, 310 web across 35 — both `tsc --noEmit` clean
  ([`docs/TEST-REPORT.md`](../docs/TEST-REPORT.md) §2).
- **Deployed** as `758f840d-452a-4b25-b687-c9fb13f1d7a3`, the first deploy that prints its cron
  schedule. Live checks: `/api/health` ok, `robots.txt` and `sitemap.xml` served, `og-image.png`
  200 `image/png` 279,010 B, the head carrying title/description/canonical/`og:*`/`twitter:*`, and
  the phase-10 `404`s unchanged.
- **CI green on the pull-request path**, and the branch protection read back through `gh api` — the
  exact payload and the read-back command are in [`docs/CI.md`](../docs/CI.md).
- **The docs link check** is part of CI: it caught a link to this very file before the file existed,
  which is the cheapest possible demonstration that it works.

## Next

- **The integration suite**, and with it the first automated proof of the parallel-booking claim.
  `docs/CI.md` has the secret name and the job shape; it needs a Neon branch and someone willing to
  own a job that touches a real database.
- **A coverage command** if D24 is to be honoured literally.
- **Prune history pruning**: `cron.job_run_details` equivalents live in Cloudflare's Cron Events,
  not in Postgres, so nothing to do. `rate_limit_windows` itself is now self-maintaining.
- **Per-event social cards** only if the product ever gets a prerender or edge render — not before.
