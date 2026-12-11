# Gatepass API — Bruno collection

An [OpenCollection YAML](https://docs.usebruno.com/opencollection-yaml/overview) collection
(Bruno v4 / Bruno ≥ 3.0) for the Gatepass API. It covers the endpoints that are
implemented today: health and auth. Events and bookings are not part of this
collection yet.

## Open it in Bruno

1. Install [Bruno](https://www.usebruno.com/downloads) v4 (any version that reads
   OpenCollection YAML).
2. **Collection → Open Collection** (or *Open Collection* on the welcome screen)
   and pick this `gatepass-api/` directory. Do not pick the repository root — the
   collection root here is `opencollection.yml`.
3. In the environment picker at the top right, choose:
   - **Production** → `https://gatepass.goutamkumar-sharmq.workers.dev`
   - **Local** → `http://localhost:8788` (`wrangler dev` on the Worker)

## Run order

Run the `auth` folder in sequence; the requests carry `seq` numbers and depend on
each other:

| seq | Request | What it proves |
| --- | --- | --- |
| 1 | Register | `201`, returns a `USER` token |
| 2 | Register (duplicate email) | `409 EMAIL_TAKEN` |
| 3 | Register (weak password) | `400 VALIDATION` |
| 4 | Login | `200`, captures `token` |
| 5 | Login (wrong password) | `401 INVALID_CREDENTIALS` |
| 6 | Become organizer | `200`, role is `ORGANIZER`, new token ≠ old token |
| 7 | Become organizer (no token) | `401 NOT_AUTHENTICATED` |

`health/health.yml` is independent and can run at any point.

Variables are runtime-only: `register` generates a unique
`bruno+<timestamp>@gatepass.test` address once per run, `login` stores its token
as `token`, and `become-organizer` sends `Authorization: Bearer {{token}}`.
No token or working credential is committed. The `bruno-test-password` value in
the bodies is a fixture for the throwaway account, not a real credential.

## Rate limits — why a second run can get `429`

`POST /api/auth/register` is limited to **5 requests per minute per IP**, and the
limiter is charged before the handler runs. One full run spends **3** of those
five: the successful registration, the duplicate, and the weak-password attempt.

So two full runs inside the same minute exceed the budget — the second run's
third registration request returns `429 RATE_LIMITED`. That is the limiter
working, not a broken test. Wait 60 seconds and run again.

`POST /api/auth/login` has a separate budget of 10 per minute per IP, which a
single run does not approach.

## Run from the CLI

From this directory (the collection root):

```sh
npm_config_cache="$PWD/../.npm-cache" npx --yes @usebruno/cli@4.4.0 run --env Production
```

`npm_config_cache` keeps npx's download cache inside the repository so the run
does not depend on (or write to) a global npm cache.

> **Version note.** Bruno CLI 4.4.0 resolves the collection from the *current
> directory* and reads a positional argument as a request or folder path inside
> that collection. The repo-root form
> `npm_config_cache="$PWD/.npm-cache" npx --yes @usebruno/cli@4.4.0 run gatepass-api --env Production`
> therefore fails immediately with `You can run only at the root of a collection`
> — no request is sent. Run the command from `gatepass-api/` as shown above, or
> `cd gatepass-api` first.

## Updating

Add new requests as `.yml` files under the matching folder, with a unique `seq`
inside that folder, and keep tests on `error.code` and status codes rather than
on human-readable messages.
