# Continuous integration

`main` is protected: every change lands through a pull request, and a pull request merges only
when two checks are green. This file is the record of what those checks are, why they need no
secrets, and what they deliberately do **not** prove.

The workflow is [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It runs on every pull
request targeting `main`, and on demand from the Actions tab.

**It deliberately does not run on pushes to `main`.** This repository commits red before it commits
green — 103 commit subjects say `(red)` — so a push-triggered run would flash red on `main` during
every TDD cycle and teach everyone that a red build is normal. Inside a pull request that same red
is the evidence the reviewer is meant to see. Protection is `strict`, so by the time anything merges
the checks have run against the tree that lands.

## What runs

| Job | Steps | Why it exists |
| --- | --- | --- |
| **verify** | `npm ci` → `tsc` API → `tsc` web → API suite → web suite → `npm run build -w @gatepass/web` | It is the same six commands the README quick start tells a reviewer to run. A pipeline with its own definition of "works" is a second product. |
| **docs** | `node scripts/check-docs-links.mjs` | The submission is documentation-heavy: a README with nineteen screenshots, six `docs/` files, fourteen decision records. The checker fails the build if a relative link, an image path or a `#anchor` stops resolving. |

`verify` takes about a minute on a standard runner: install ~35 s, the two suites ~14 s together,
the production build ~1 s. `docs` installs nothing — the checker imports only `node:*` and shells
out to git.

The build is part of the gate on purpose. `npm run deploy` builds `apps/web/dist` itself, so a pull
request that typechecks and tests but cannot produce a bundle would fail at deploy time, on `main`,
after the merge.

## Why it needs no secrets

Both suites are hermetic: the API tests run against faked repositories, faked limiters and an
injected clock (`docs/TESTING.md` §2), and the web tests stub `fetch`. Nothing opens a socket, so
there is no `DATABASE_URL` or `JWT_SECRET` in the workflow, and a pull request from a fork gets the
full check. `npm ci` runs the repository's `postinstall` (`prisma generate`), which needs no
database: the Prisma 7 schema carries no URL and the runtime connection arrives through the driver
adapter. Verified on 2026-12-13 by generating the client with `DATABASE_URL` and `DIRECT_URL`
unset — it succeeds.

## Branch protection

Applied on 2026-12-13 with `gh api` (admin on the repository), so it is reproducible rather than a
memory of clicking through settings:

```bash
gh api -X PUT repos/Goutam-11/gatepass/branches/main/protection \
  -H 'Accept: application/vnd.github+json' --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["verify", "docs"] },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": false,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 0
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

In words:

- **A pull request is mandatory**, including for the owner. `required_approving_review_count: 0`
  means a self-authored PR needs no second human — there is no second human — but the merge still
  goes through the PR path and cannot be a direct push.
- **`strict: true`** means the branch must be up to date with `main` before merging, so the checks
  ran against what will actually land.
- **`enforce_admins: true`** closes the "I am the owner, I will just push" hole. The cost is real:
  an urgent fix now needs a branch and a PR like anything else. If protection ever has to come off,
  `gh api -X DELETE repos/Goutam-11/gatepass/branches/main/protection` removes it — an act to be
  deliberate about, and to put back.
- Force pushes and branch deletion are refused.

### The first pull request through it

`#1` (`chore/pr-template`, merged 2026-12-13 12:21 UTC) is the proof that the gate works end to end
rather than in principle: both contexts reported on the PR path — `verify` in 54 s, `docs` in 18 s —
the merge went through the protected branch, and `main` advanced by a merge commit. The run before
the trigger change had only ever executed on `push`, which is exactly the case that would have let
a merge-required context name go unverified until someone tried to merge.

Read it back with:

```bash
gh api repos/Goutam-11/gatepass/branches/main/protection --jq '{
  checks: .required_status_checks.contexts,
  strict: .required_status_checks.strict,
  pr_required: (.required_pull_request_reviews != null),
  admins: .enforce_admins.enabled
}'
```

## The everyday loop

```bash
git switch -c fix/some-defect
# … red → green → refactor, the usual three commits …
git push -u origin fix/some-defect
gh pr create --fill          # the repository's PR template is not used; --fill is enough
gh pr checks --watch         # verify + docs
gh pr merge --squash --delete-branch   # or --merge, if the TDD rhythm should stay visible
```

Prefer `--merge` (or `--rebase`) over `--squash` for behaviour changes: this repository is graded on
its red → green → refactor history, and squashing it would erase the evidence the assessment asks
for. Force pushes are blocked, so a PR branch that goes wrong is fixed by a new commit, not a
rewrite.

## What the green tick does not prove

**There is no integration job, and no integration suite in this repository.** The database-level
claims — eight parallel bookings against one remaining seat producing exactly one `201`, the
`ON DELETE RESTRICT` refusal, the rate-limit windows — are covered by unit tests against a fake
Prisma (which pins the SQL text and the bound values), by the schema's own `CHECK` constraint, and
by live probes recorded in [`../decisions/phase-6-bookings.md`](../decisions/phase-6-bookings.md).
They are not covered by anything that runs on every push. See
[`TEST-REPORT.md`](TEST-REPORT.md) §8, which rates each claim by the strength of its evidence.

To close it, the missing pieces are:

1. A dedicated Neon branch (the project's `test` branch exists and is empty by design), with its
   pooled connection string stored as the repository secret `NEON_TEST_DATABASE_URL`.
2. A second workflow — `integration.yml` — whose job applies `prisma migrate deploy` to that branch,
   seeds nothing, and runs `apps/api/tests/integration/**`. It must truncate between tests and run
   the specs with `fileParallelism: false`; the parallel-booking spec is the reason the job exists.
3. A `paths` filter so it does not run for documentation-only pull requests, and
   `if: ${{ github.event_name == 'workflow_dispatch' || github.event_name == 'pull_request' }}` so a
   fork's PR (which gets no secrets) skips it instead of failing red.

It is not committed yet because it cannot be verified without the branch and the secret, and a
workflow that is written but never run is a claim, not a check. Until then this file is the honest
description of the gate.
