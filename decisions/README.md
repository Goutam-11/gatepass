# Decision records

[`docs/PLAN.md`](../docs/PLAN.md) is the contract: what we decided and why, written before the work. These files are the narrative behind it — **per phase, what was planned, what got built, what broke, and what we did about it**.

The point is not a highlight reel. Two of the most useful entries here are a test that was wrong and three bugs that only appeared in production after 97 unit tests were green.

## Phases

| Phase | Document | Status |
| --- | --- | --- |
| 0 | [Foundation](phase-0-foundation.md) | done |
| 1 | [Platform spike](phase-1-platform-spike.md) | done |
| 2 | [Domain rules](phase-2-domain.md) | done |
| 3 | [Schema and migration](phase-3-schema-and-migration.md) | done |
| 4 | [Authentication](phase-4-authentication.md) | done |
| 4b | [Rate limiting](phase-4b-rate-limiting.md) | done |
| 5 | [Events](phase-5-events.md) | done |
| 6 | [Bookings](phase-6-bookings.md) | done |
| 7 | [SPA core](phase-7-spa-core.md) | done |
| 8 | [SPA rest](phase-8-spa-rest.md) | done |
| 9 | [Design pass](phase-9-design.md) | done |
| 10 | [Gap closure](phase-10-gap-closure.md) | done |
| 11 | [Hardening](phase-11-hardening.md) | done |
| 12 | [Scaling tranche](phase-12-scale-tranche.md) | done |
| — | [Tooling: Bruno collection](tooling-api-collection.md) | done |

## Conventions used in these records

- **Objective** — the phase's exit criterion, copied from the plan so drift is visible.
- **Implemented** — real commit hashes, so any claim can be checked with `git show`.
- **Issues** — symptom first, then the evidence that identified the cause, then the resolution. Guesses that turned out wrong are kept, because being wrong in a documented way is cheaper than being wrong quietly.
- **Decisions** — the ones that changed the plan, with the trade-off that was accepted.
- **Verification** — how we knew it worked, separate from "tests pass".
