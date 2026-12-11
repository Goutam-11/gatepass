# Phase 0 — Foundation

**Objective:** a repository where the first commit is honest, the toolchain reproduces, and the contract exists before any code.

## Implemented

| Commit | What |
| --- | --- |
| `1c294d6` | `docs: add gatepass design blueprint` — 27 decisions, schema, flows, risks, nine-phase plan |
| `9e87f57` | `docs: amend blueprint for pagination, rate limiting and event imagery` — review feedback turned three scope cuts into D28–D30 |
| `a2b2550` | `feat: scaffold Express-on-Workers API with health probe` — npm workspaces, tsconfig base, `wrangler.jsonc`, the `createApp()` seam |

Structure: `apps/api`, `apps/web` (not yet created), `packages/shared` (not yet created), `docs/PLAN.md`, `decisions/`.

## Issues

**The working directory was already somebody else's repository.** `git remote -v` pointed at `Goutam-11/hyperbola`, with 14 commits dated 2026-09-11 → 09-13 and an empty `HEAD` tree. The assessment requires a fresh repository whose first commit post-dates the assessment, and rejects reused work. Creating `gatepass/` as its own repository with its own `git init` was the only safe move — the parent directory's history never enters the submission.

**`pnpm` is unusable here.** `corepack` fails with `EROFS: read-only file system, mkdir '/home/.../.cache/node/corepack'`. npm workspaces were chosen instead — not a preference, a constraint.

**`npm install` failed with `EROFS` on its own cache.** `~/.npm` is read-only in this environment. A `.npmrc` with `cache=.npm-cache` did **not** work: npm silently ignores a relative cache path and still wrote to `~/.npm`. The working form is an explicit flag, `npm install --cache "$PWD/.npm-cache"`, with the literal path recorded in `.npmrc`'s comment so the next person does not repeat the experiment.

**Version guesses were wrong twice.** I placed `@cloudflare/workers-types@^4.20261001.0` in the manifest, which does not exist (`5.x` is current), and assumed TypeScript 5 (`7.0.2` is current). Both were caught by `npm install` rather than by review, which is the correct place for them to surface.

## Decisions

- **Fresh repo, no reused history** — required by the assessment and by honesty; the earlier work is a different product.
- **npm workspaces over pnpm/bun** — the only package manager exercised end to end here.
- **Three commits per behaviour** (D23) — a red commit is the only durable proof that the test was written first.
- **Git identity pinned to the noreply address** — `159244984+Goutam-11@users.noreply.github.com`, so commits map to the account without exposing a personal address.

## Verification

`npm test` green in CI terms (empty suite at that point), `docs/PLAN.md` committed, working tree clean, and the migration-free scaffold deployable in Phase 1.
