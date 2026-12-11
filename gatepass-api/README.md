# Gatepass API — Bruno collection

An [OpenCollection YAML](https://docs.usebruno.com/opencollection-yaml/overview) collection
(Bruno v4 / Bruno ≥ 3.0) for the Gatepass API. It covers the endpoints that are
implemented today: health, auth and events (Phase 5). Bookings are not part of
this collection yet.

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

A full run is 46 requests: `auth/`, then `events/`, then `health/`. Folders run in
name order, and `info.seq` orders the requests inside a folder, so `seq` restarts
at 1 in each folder.

### `auth/` — two accounts, before anything else

| seq | Request | What it proves |
| --- | --- | --- |
| 1 | Register | `201`, returns a `USER` token; captures `userId`, `userToken`, `email` |
| 2 | Register (duplicate email) | `409 EMAIL_TAKEN` |
| 3 | Register (weak password) | `400 VALIDATION` |
| 4 | Login | `200`, captures `token` |
| 5 | Login (wrong password) | `401 INVALID_CREDENTIALS` |
| 6 | Become organizer | `200`, role is `ORGANIZER`, new token ≠ old token |
| 7 | Become organizer (no token) | `401 NOT_AUTHENTICATED` |
| 8 | Register (second organizer) | `201`; captures `userIdB`, `userTokenB`, `emailB` |
| 9 | Become organizer (second organizer) | `200`; captures `tokenB` |

Two organizers exist because the ownership guard can only be shown to work when
the caller is *allowed* to organize but does not own the event — otherwise a
`403` and a `404` are indistinguishable. `userToken` is A's plain-`USER` token,
kept from seq 1 before the role change replaces `token`, so the "a `USER` cannot
create an event" case costs no extra registration.

### `events/` — create, filter, mutate, delete

| seq | Request | What it proves |
| --- | --- | --- |
| 1–3 | Create (A), Create (second), Create (third) | `201`; code normalized, `seatsAvailable == seatsTotal`, `INR`, `imageUrl` null when omitted; distinct venue / category / price / date |
| 4 | Create (duplicate code, different case) | `409 EVENT_CODE_TAKEN` |
| 5 | Create (invalid body) | `400 VALIDATION` with `fields` |
| 6 | Create (code too short) | `400 EVENT_CODE_INVALID` |
| 7 | List | `200`; upcoming only, ascending, default `pageSize` 12 |
| 8 | List (`pageSize=100`) | `meta.pageSize` clamps to 48 |
| 9 | List (`page=999999&pageSize=2`) | `meta.page` clamps to the last page |
| 10 | Search `q`, mixed case | case-insensitive name match |
| 11–13 | Search by `venue`, `category`, `minPrice`+`maxPrice` | every row satisfies the filter |
| 14 | Search `from`+`to` at one instant | both boundaries inclusive |
| 15 | Search with every filter | the filters compose |
| 16 | Search with no match | `200`, `total` 0 |
| 17 | List mine | exactly this run's three events, ascending |
| 18–19 | Create as `USER`, Create with no token | `403 FORBIDDEN`, `401 NOT_AUTHENTICATED` |
| 20 | Update | `200`; the fields sent changed, the fields not sent survived |
| 21–22 | Update as B, Update with no token | `403`, `401` |
| 23 | Update with `seatsTotal` | `400 VALIDATION` (capacity goes through add-seats) |
| 24 | Update unknown id | `404 NOT_FOUND` |
| 25 | Add seats | `200`; both counters move by exactly `seats` |
| 26–28 | Add seats as B, no token, `seats: 0` | `403`, `401`, `400` |
| 29–31 | Delete as B, no token, unknown id | `403`, `401`, `404` |
| 32 | Delete | `204` with an empty body |
| 33–34 | List mine / search after delete | the deleted event is gone from both |
| 35–36 | Delete second, Delete third | `204` each; the run leaves the catalogue as it found it |

Every mutating request asserts the state change rather than the status alone:
add-seats checks that `seatsTotal` and `seatsAvailable` moved together, update
checks that the fields it did not send survived, seq 33 proves that exactly one
delete landed (B's `403` and the unauthenticated `401` did not), and seqs 35–36
remove the two survivors so a full run is **net-zero** on the catalogue. Those
two cleanups are strictly last because `list-mine` and the post-delete requests
need the second and third events to still exist.

Event codes and names carry a `Date.now()` stamp generated in a before-request
script, so a rerun never collides with the previous run's unique code and the
exact-match assertions stay exact in a shared database.

**Verified:** 46/46 requests and 133/133 tests against the deployed Worker, plus
two runs against a local stand-in for the Phase 5 contract — once on an empty
database and once with the previous run's events still present.

## Rate limits — why a second run can get `429`

`POST /api/auth/register` is limited to **5 requests per minute per IP**, and the
limiter is charged before the handler runs. One full run spends **4** of those
five: A's registration, the duplicate, the weak-password attempt, and B's
registration.

So a second full run inside the same minute exceeds the budget — the second run's
fourth registration request returns `429 RATE_LIMITED`. That is the limiter
working, not a broken test. Wait 60 seconds and run again.

`POST /api/auth/login` has a separate budget of 10 per minute per IP, which a
single run does not approach (2 requests).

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

> **Query strings live in `url`, not in `http.params`.** Bruno CLI 4.4.0 parses
> `http.params` into the request object but never appends it when sending: a local
> mock received `GET /api/events/search` with no query string at all. The search
> and pagination requests therefore write the query into `url` and rely on
> `encodeUrl: true` for encoding (`Convention Centre` → `Convention%20Centre`).

## Updating

Add new requests as `.yml` files under the matching folder, with a unique `seq`
inside that folder, and keep tests on `error.code` and status codes rather than
on human-readable messages. Assert the effect of a mutation, not only its status.
