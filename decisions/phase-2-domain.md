# Phase 2 — Domain rules

**Objective:** the business rules as pure functions, under TDD, before any of them touches HTTP or Postgres.

## Implemented

| Commit | What |
| --- | --- |
| `2b8e493` | `test: specify ticket-count rules (red)` — 22 assertions, run and observed failing on a missing module |
| `f4227fe` | `test: correct an inventory expectation the cap forbids` |
| `e903bb6` | `feat: enforce ticket-count rules` |
| `927aaa6` | `refactor: name the ticket-count predicates` |
| `0b48a2b` | `test: specify event-code normalisation (red)` |
| `d800d3b` | `feat: normalise event codes before persistence` |

Files: `lib/tickets.ts`, `lib/eventCode.ts`, `lib/errors.ts` (`DomainError` with code + status), `lib/clock.ts` (injected time). 39 tests green at the end of the phase.

## Issues

**The first red test contained a contradiction, and the red run is what exposed it.** I asserted that 37 remaining seats could be bought in one booking, in the same suite as a 10-per-booking cap. The implementation failed that test for the right reason — the rule was correct, the test was wrong. Rather than quietly loosening the assertion, the suite was split into two cases: the in-cap case (`7 of 7`), and an explicit case pinning that **the cap wins over availability** (`37 of 37` → `TICKET_LIMIT`). That second case is now the documentation for a genuine ordering decision.

**Ordering of failures was itself a design question.** A request for 11 tickets against 5 seats violates two rules. The implementation reports the policy breach first, because that is the one the caller can fix; reporting "only 5 seats left" invites a retry that still fails.

**Non-numeric payloads reach the domain layer.** `{ "tickets": "2" }` is a client bug, so the validator takes `unknown` and rejects it with `TICKET_INVALID_COUNT` instead of relying on TypeScript, which does not exist at runtime.

## Decisions

- **Cap first, availability second.** Deterministic ordering, tested both ways.
- **`DomainError` carries its own status.** The HTTP mapper stays dumb, and tests assert on `code` rather than on prose that will be reworded.
- **Codes are normalised before persistence**: trim → uppercase → `^[A-Z0-9-]{4,32}$`. A case-only duplicate must be a `409`, not a unique-constraint failure the client cannot interpret.
- **Time is injected**, so "has this event started?" is testable without freezing the process clock.

## Verification

`npx vitest run` → 39 tests, 2 files. No database, no HTTP, no clock dependency.
