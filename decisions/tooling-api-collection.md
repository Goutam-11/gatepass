# Tooling — Bruno API collection

**Objective:** a collection a reviewer (or I) can run against the deployed API without hand-writing curl commands, and that fails loudly when a behaviour regresses.

## Implemented

Commit `fd337fd` — `test: add a Bruno collection for health and auth` (12 files).

```
gatepass-api/
├── opencollection.yml          # OpenCollection YAML root
├── README.md
├── environments/
│   ├── Local.yml               # baseUrl http://localhost:8788
│   └── Production.yml          # the deployed Worker
├── health/health.yml
└── auth/
    ├── register.yml                        seq 1
    ├── register-duplicate.yml              seq 2
    ├── register-weak-password.yml          seq 3
    ├── login.yml                           seq 4
    ├── login-wrong-password.yml            seq 5
    ├── become-organizer.yml                seq 6
    └── become-organizer-without-token.yml  seq 7
```

Requests use `seq` so the sequence is meaningful: `register` creates a throwaway account, `login` captures its token, `become-organizer` spends it. The email is generated once per run in `register`'s `before-request` and reused; the token is captured at runtime, so **no credential is committed**.

## Issues

**The CLI command in the brief was wrong, and the teammate proved it rather than working around it silently.** Bruno CLI 4.4.0 resolves the collection from the process working directory — the positional argument is a request or folder *inside* the current collection, not a path to it. Running `npx @usebruno/cli run gatepass-api --env Production` from the repo root fails before sending anything:

```
You can run only at the root of a collection
```

The working invocation is from inside the collection:

```sh
cd gatepass-api
npm_config_cache="$PWD/../.npm-cache" npx --yes @usebruno/cli@4.4.0 run --env Production
```

The collection README documents the working command and keeps the failing one in a version note, so a reader does not conclude the YAML is broken.

**The collection has to live with the rate limiter.** Registration is 5 per minute per IP, and *failed* attempts are charged before validation, so one full run spends 3 of the 5 (register, duplicate, weak-password). Two consecutive runs inside a minute make the second one see a legitimate `429`. The README states the arithmetic; the fix when it happens is to wait sixty seconds.

**Phase 5 update:** the collection now creates a second organizer so the IDOR case is real, so a full run spends 4 of the 5. When the fourth is refused, the IDOR requests do not fail with `403` — they fail with `401`, because the missing token also empties the Authorization header. Wait sixty seconds; do not "fix" the assertions.

## Decisions

- **OpenCollection YAML, not legacy `.bru`.** Bruno moved to YAML at 3.0 and v4 is current (2026). YAML diffs and reads correctly on GitHub for someone who never opens Bruno, which matters for a collection included in a submission.
- **Production is the default verified environment.** The deployed Worker is the honest target for a reviewer; `Local.yml` exists for `wrangler dev` but was not exercised (nothing was listening on 8788 during the build, and starting `wrangler` was out of the teammate's scope).
- **Assertions on codes, not prose.** `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `NOT_AUTHENTICATED` and `VALIDATION` are stable contracts; messages are copy and will change.
- **`become-organizer` asserts the token actually changed.** A refreshed session is the point of that endpoint, so a test that only checked the role would miss a half-implementation.

## Verification

Independent CLI run against production:

```
Status ✓ PASS · Requests 8 (8 passed) · Tests 19/19 · Duration 20841 ms
```

Not covered, deliberately: the `Local` environment, the `503` health branch (cannot be forced on the deployed Worker), and the `429` path (triggering it burns the registration budget for every subsequent run).

## Next

When Phase 5 and 6 land, the same folder gains `events/` and `bookings/` requests — `events` CRUD with the owner-or-admin guard, search filters, then the booking and cancellation flows including the sold-out and double-cancel cases.
