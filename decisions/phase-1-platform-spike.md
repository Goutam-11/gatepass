# Phase 1 — Platform spike

**Objective:** prove Express runs on Cloudflare Workers and reaches Neon, *before* any domain code exists. If the platform could not carry the design, this was the cheapest place to find out.

## Implemented

| Commit | What |
| --- | --- |
| `a2b2550` | `createApp()` seam, `worker.ts` adapter (`createServer` + `httpServerHandler`), `server.ts` Node adapter, `/api/health` |
| `ea3f473` | `chore: wire the Neon branch secret and prove the database round trip` — secret upload, redacting probe script |
| `568c2ca` | `docs: mark phase 1 done and record two environment constraints` |

The health endpoint distinguishes three states instead of crashing: `db: "unconfigured"` (no secret), `db: "unreachable"` (query failed), `db: "ok"`.

## Issues

**`wrangler` was not installed** — I had inferred it from the registry, not from the machine. `npx wrangler` fetches it on demand; it is also pinned in `devDependencies` so reviewers get the same version.

**`wrangler login` could not persist its token.** It writes to `~/.config/.wrangler`, which is read-only here, so the OAuth round trip succeeded and then failed to save. `WRANGLER_HOME` is ignored by wrangler; **`XDG_CONFIG_HOME`** is the variable that works. Every wrangler command in this project therefore runs with `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.

**The connection string was rejected as an invalid URL.** The value in `.env` was wrapped in single quotes (`'postgresql://…'`), which `new URL()` will not parse. Stripped on write, and the pattern recorded so it does not recur.

**A Neon error printed the database password into the session transcript.** The driver embeds the full connection string in some failures. `scripts/db-probe.mjs` now redacts `postgresql://…` from every error before printing. This is also why the 500 handler was later changed (see Phase 4).

**Local DNS could not resolve `*.aws.neon.tech`.** Symptom: `fetch failed` locally, `Can't reach database server` from Prisma. Diagnosed by comparing resolvers: `systemd-resolved` was pointed at the ISP resolver `10.83.42.35`, which returned nothing for that zone, while `dig @1.1.1.1` answered with the endpoint's IPs. Later fixed at the OS level (`resolvectl dns wlp2s0 1.1.1.1 8.8.8.8`); until then, verification went through the deployed Worker, which resolves the host on Cloudflare's network.

## Decisions

- **D3, the `createApp()` seam.** `app.ts` holds every route and imports nothing platform-specific; `worker.ts`, `server.ts` and (unused) `vercel.ts` are thin adapters. Hosting stays a 20-line decision.
- **`PrismaNeonHttp` over `PrismaNeon`.** Primary-source research showed the WebSocket pool must be opened and closed inside one request in edge runtimes, and there is an open report of per-request clients exhausting memory. HTTP mode is stateless, so a module-scope client is safe. Its `startTransaction()` rejects — which is why D13's single-statement CTE design is mandatory rather than stylistic.
- **`runtime = "workerd"` in the generator.** Without it the client compiles query-compiler WASM at runtime and `workerd` refuses (`Wasm code generation disallowed by embedder`). Prisma's own Cloudflare guide omits this field.
- **Degrade, never crash.** A missing secret produces a readable `503`, not an opaque isolate failure.

## Verification

```
GET /api/health   → 200 {"ok":true,"db":"ok"}
GET /api/nope     → 404 {"error":{"code":"NOT_FOUND",…}}
Bundle 1.59 MB gzip · startup 48–54 ms
```
