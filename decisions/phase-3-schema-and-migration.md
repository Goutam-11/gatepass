# Phase 3 — Schema and migration

**Objective:** three tables, the constraints Prisma cannot express, and a migration that a reviewer can replay.

## Implemented

| Commit | What |
| --- | --- |
| `4c27c4b` | `feat: model users, events and bookings` — schema + `migrations/20261211124000_init/migration.sql` |
| `83b7751` | `docs: record why integration specs run in CI, not locally` |
| `32748bc` | `docs: record how the initial migration reached the database` |

Tables are `snake_case` (mapped from camelCase models) so the raw booking SQL stays readable. `uuid` primary keys, `timestamptz(3)`, integer paise, a unique index on the normalised event code, and three CHECK constraints:

```sql
ALTER TABLE "events" ADD CONSTRAINT "events_seats_sane"
  CHECK ("seats_available" >= 0 AND "seats_available" <= "seats_total");
ALTER TABLE "events" ADD CONSTRAINT "events_price_sane" CHECK ("price_paise" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_sane" CHECK (tickets >= 1);
```

## Issues

**Prisma 7 removed `url` from the `datasource` block.** The generated schema was rejected with `P1012: The datasource property url is no longer supported`. Migrations now read their URL from `prisma.config.ts` (`DIRECT_URL`), and the runtime URL is supplied by the driver adapter.

**`prisma migrate diff --to-schema-datamodel` no longer exists.** Renamed to `--to-schema`. Migration SQL was generated offline, which is worth knowing: producing a migration does not require a reachable database.

**`prisma@latest` resolves to an 8.0 release candidate** while `@prisma/client@latest` is 7.10.1 — the documented install command yields a mismatched pair. Everything is pinned to `7.10.1`, including `@prisma/adapter-neon`.

**`prisma migrate deploy` could not run at all.** Local DNS could not resolve `*.aws.neon.tech` (see Phase 1), and the failure was identical from the terminal: `P1001: Can't reach database server`. Applying the migration therefore went through the Neon MCP:

1. `prepare_database_migration` applied the SQL to a throwaway branch (`br-square-water-bintqgjj`).
2. Verified tables, columns and all three CHECK constraints on that branch.
3. Proved the guard actually bites by attempting the oversell a careless implementation would allow: `ERROR: new row for relation "events" violates check constraint "events_seats_sane" (SQLSTATE 23514)`.
4. `complete_database_migration` promoted it to `production` and deleted the temporary branch.

**The leftover risk was the migration ledger.** Prisma records applied migrations in `_prisma_migrations`; applying DDL outside the CLI leaves no row, so `migrate status` would claim the migration was pending against a database that already had the tables, and the next `deploy` would fail on `CREATE TABLE "users"`. The row was written by hand with the real SHA-256 of the migration file (`74f57ffa…`) and 20 applied steps. When DNS was fixed, `prisma migrate status` answered **"Database schema is up to date!"** — Prisma recomputed the checksum and agreed, which is the only verification of that shortcut worth having.

## Decisions

- **CHECK constraints in SQL, not only in application code.** The database refuses to represent an oversell, so a future code path cannot forget the rule.
- **The ledger is not optional.** A hand-applied migration without its ledger row is a lie that surfaces later.
- **Integration specs run in CI, not locally** (amends D24). The `test` branch (`br-restless-feather-bijfnvzm`) is deliberately left empty so CI exercises `migrate deploy` for real rather than replaying another hand-forged state.

## Verification

`prisma migrate status` → up to date · `information_schema` lists `users`, `events`, `bookings`, `_prisma_migrations` · oversell insert rejected with SQLSTATE `23514`.
