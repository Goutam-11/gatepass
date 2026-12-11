# Phase 4 — Authentication

**Objective:** register, login, become-organizer, a JWT guard and a role guard — all unit-tested against faked repositories, then proven in production.

## Implemented

Seven behaviours, each as its own red → green → refactor cycle (22 commits). Representative hashes:

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Password hashing | `e2a3582` | `70f91a4` | `1b53cf6` |
| JWT signing/verification | `dcc3477` | `d2ac435` | `04f540c` |
| Registration | `34fa7b3` | `b45626b` | `a0ca4a6` |
| Login | `b5c946c` | `886fcbd` | `db83f04` |
| Become organizer | `e24f790` | `8be3704` | `5b1ccf5` |
| Guard + role check | `ab6a02c` | `4ace477` | `fc67cca` |
| HTTP routes | `d45da9f` | `0a42090` | `7be6a37` |

Files: `lib/password.ts` (PBKDF2 over WebCrypto), `lib/tokens.ts` (jose, HS256, 24 h), `auth/service.ts`, `auth/credentials.ts`, `auth/guard.ts`, `auth/routes.ts`, `auth/repository.ts`, `types/express.d.ts`.

## Issues

The unit suite was green at 97 tests and **three bugs were only visible against the deployed Worker**. Each was fixed with a failing test first.

**1. Registration returned 500. Password hashing did not exist on this platform.**
Symptom: every `POST /api/auth/register` → `500`. A `wrangler tail` gave the cause in one line:
```
NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported (requested 600000)
```
workerd caps PBKDF2 at 100 000 iterations. I had specified 600 000 from OWASP's guidance, and **Node enforces no such limit**, so no local test could have failed. Resolution: 100 000, with a test asserting the ceiling so the next person learns it in CI instead of production (`0ac6ed1` → `c41181b`).

**2. A duplicate email returned 500 instead of 409.**
Two wrong assumptions at once. `instanceof Prisma.PrismaClientKnownRequestError` does not survive bundling into a Worker, and Prisma's documented `P2002` is **not** what the Neon HTTP driver adapter raises: a temporary diagnostic log showed `{"code":"23505","own":["code","meta","clientVersion","name"]}` — the Postgres SQLSTATE. Resolution: structural matching on `error.code`, accepting both `23505` and `P2002` (`b51c03f` → `c522866`).

**3. The 500 handler echoed `error.message` to clients.**
Prisma and Neon driver errors can embed the full connection string, and this endpoint is public. Resolution: domain errors keep their message and status; everything else returns a generic `INTERNAL_ERROR` while the detail goes to the Worker log (`4fad4e1` → `40b5647`).

**Wiring gap.** The auth router only mounts when a signing secret exists, and no runtime supplied one, so `/api/auth/*` would have been a silent 404 in production. Resolution: `worker.ts` and `server.ts` now pass `JWT_SECRET`, and the secret was generated and uploaded (`3e39dc6`). Failing closed on a missing secret is deliberate: a visible 404 is worse than a refused boot only if nobody looks at logs — the health endpoint is where it becomes visible.

## Decisions

- **PBKDF2 at the platform ceiling**, with the iteration count embedded in each record so an upgrade is additive and only affects new hashes. Rate limiting (D29) carries the remaining weight against offline guessing.
- **One error for both login failure paths** — unknown email and wrong password return an identical `INVALID_CREDENTIALS` 401, so the endpoint is not an account oracle.
- **Roles are promoted through a table, not an `if`**: `USER → ORGANIZER`, `ORGANIZER` idempotent, `ADMIN` never demoted. Becoming an organizer returns a fresh token because the role claim changed.
- **No supertest.** Route tests start a real `node:http` server on an ephemeral port and use `fetch`, so they still exercise the full stack minus the database, with no new dependency.
- **Known limitation, documented rather than hidden:** failed-login timing is not equalised for unknown emails. Enumeration is prevented at the code and message level; a dummy-hash pass is the obvious follow-up if this were production.

## Verification

Against the live Worker:

```
register 201 · duplicate 409 · login 200 · wrong password 401
weak password 400 · no token 401 · bad token 401 · become-organizer 200 (fresh ORGANIZER token)
```

Suite at the end of the phase: **102 tests, 11 files**, `tsc --noEmit` clean.
