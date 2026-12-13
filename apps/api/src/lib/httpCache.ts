import type {
  NextFunction as ExpressNextFunction,
  Request as ExpressRequest,
  Response as ExpressResponse,
} from "express";

/**
 * Cache directives for the two halves of the events API.
 *
 * The public catalogue is the same page for every reader, and the only thing
 * that changes under it is the seat count. Thirty seconds of that is accepted
 * deliberately: the booking form re-reads before it asks for seats and the
 * server enforces the truth in one statement, so a stale list can lose a click,
 * never oversell. `stale-while-revalidate` lets a shared cache answer instantly
 * while it refreshes, which is the difference between a page view costing two
 * Neon round trips and costing none.
 *
 * The header is the agreed shape, but the two directives are not additive:
 * Cloudflare's cache-control reference says `s-maxage` disables
 * `stale-while-revalidate` (RFC 9111 gives `s-maxage` proxy-revalidate
 * semantics), and the Worker's own Cache API ignores `stale-while-revalidate`
 * on `put`/`match` altogether. The 30 s shared TTL is what every path here
 * enforces; the token stays on the wire as agreed, without extending it.
 *
 * Everything scoped to the caller, or that changes the catalogue, must not be
 * stored by any cache: one organizer's console is not another's page.
 */
export const PUBLIC_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";
export const PRIVATE_CACHE_CONTROL = "private, no-store";

/**
 * The slice of the Cache API this app uses. `caches.default` is wider, but
 * only these two methods are called, and a narrow type is what lets the specs
 * pass a fake: node has no `caches` global to stand in for.
 */
export type HttpCache = {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
};

/**
 * The Worker's own cache when the platform has one, the injected one first,
 * `null` under node. `null` means "run uncached", never "throw": a request
 * must not fail because an optimisation is unavailable.
 */
export function resolveHttpCache(injected?: HttpCache): HttpCache | null {
  if (injected !== undefined) {
    return injected;
  }

  // `@cloudflare/workers-types` declares `caches` globally, but node/vitest
  // does not define it at runtime; the double cast keeps the platform type out
  // of the Express-facing contract we actually depend on.
  const platform = (globalThis as unknown as { caches?: { default?: HttpCache } }).caches;

  return platform?.default ?? null;
}

/**
 * Marks a route private before its guards run, so a 401 or a 403 is as
 * uncacheable as the success it never became. Placed ahead of `authenticate` in
 * the chain for exactly that reason.
 */
/**
 * Why a public read was answered the way it was: `hit`, `miss`, `bypass` (a
 * token was sent, so the cache was not consulted) or `off` (no Cache API in this
 * runtime — node, or a host without functional cache operations).
 */
export const CACHE_STATUS_HEADER = "x-gatepass-cache";

export function privateNoStore(
  _req: ExpressRequest,
  res: ExpressResponse,
  next: ExpressNextFunction,
): void {
  res.set("Cache-Control", PRIVATE_CACHE_CONTROL);
  next();
}

/**
 * One URL per page. The transformations are all ones Express itself treats as
 * the same request:
 *
 * - scheme and host are case-insensitive and `:443`/`:80` are the defaults, so
 *   `new URL` lowercases and drops the port;
 * - `/api/events` and `/api/events/` reach the same handler (routing is not
 *   strict), so trailing slashes go;
 * - `?b=2&a=1` and `?a=1&b=2` are the same query, so names are sorted;
 * - `%20` and `+` both mean a space in a query, and URLSearchParams emits one
 *   spelling for both.
 *
 * Two things are deliberately *not* done. Parameters are never dropped: every
 * one of them changes the filters, and dropping one would alias two pages.
 * Repeated names are not reordered: repeated parameters can be
 * order-significant, so only the names are sorted and the values keep the
 * order they arrived in.
 */
export function normaliseCacheKey(rawUrl: string): string {
  const url = new URL(rawUrl);

  url.hash = "";

  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.length === 0 ? "/" : path;

  const pairs = [...url.searchParams.entries()];
  pairs.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  url.search = new URLSearchParams(pairs).toString();

  return url.toString();
}

/** The full request URL, including the mount path (`req.originalUrl`). */
export function publicCacheKey(req: ExpressRequest): string {
  const host = req.get("host") ?? "localhost";

  return normaliseCacheKey(`${req.protocol}://${host}${req.originalUrl}`);
}

/**
 * Produce a public JSON read through the Worker's cache.
 *
 * A request carrying `Authorization` is answered uncached *and* private: a
 * signed-in client may send its token to a public route, and caching that
 * response under the URL alone would make it the anonymous page. The route's
 * payload is public today, so this is conservative rather than necessary —
 * which is the point of saying it here once instead of trusting every future
 * public route to stay role-independent.
 */
export async function sendPublicJson(
  req: ExpressRequest,
  res: ExpressResponse,
  cache: HttpCache | null,
  produce: () => Promise<unknown>,
): Promise<void> {
  // A refused read is not a page. The app's error middleware renders it later
  // and keeps whatever headers the handler had already set.
  res.set("Cache-Control", PRIVATE_CACHE_CONTROL);

  if (req.header("authorization") !== undefined || req.method !== "GET") {
    const payload = JSON.stringify(await produce());
    res.set(CACHE_STATUS_HEADER, "bypass");
    sendJson(res, 200, payload, PRIVATE_CACHE_CONTROL);
    return;
  }

  const key = publicCacheKey(req);

  if (cache !== null) {
    const hit = await matchSafely(cache, key);
    if (hit !== undefined && hit !== null) {
      res.set(CACHE_STATUS_HEADER, "hit");
      await replayJson(res, hit);
      return;
    }
  }

  const payload = JSON.stringify(await produce());

  if (cache !== null) {
    await putSafely(cache, key, jsonResponse(payload));
  }

  // A hit and a miss are otherwise indistinguishable from outside, and the log
  // line does not count queries yet. This is how the deployment's cache can be
  // checked at all — and how its absence on a host without functional Cache API
  // operations shows up as `off` rather than as a silent slowdown. Set before the
  // body: a header written after `send` is a header the client never sees.
  res.set(CACHE_STATUS_HEADER, cache === null ? "off" : "miss");
  sendJson(res, 200, payload, PUBLIC_CACHE_CONTROL);
}

/** The exact Response the Cache API will store; the headers are the contract. */
function jsonResponse(payload: string): Response {
  return new Response(payload, {
    status: 200,
    headers: {
      "Cache-Control": PUBLIC_CACHE_CONTROL,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

/**
 * Replays a stored response. The headers come from the cached copy, not from
 * the constants: if the stored copy had lost Cache-Control, this is what makes
 * that visible instead of silently re-missing on the next request.
 */
async function replayJson(res: ExpressResponse, cached: Response): Promise<void> {
  const payload = await cached.text();

  sendJson(
    res,
    cached.status,
    payload,
    cached.headers.get("cache-control") ?? PRIVATE_CACHE_CONTROL,
    cached.headers.get("content-type") ?? "application/json; charset=utf-8",
  );
}

function sendJson(
  res: ExpressResponse,
  status: number,
  payload: string,
  directive: string,
  contentType = "application/json; charset=utf-8",
): void {
  res.status(status).set({ "Cache-Control": directive, "Content-Type": contentType }).send(payload);
}

/** A cache read that fails is a miss; the request still has to be answered. */
async function matchSafely(cache: HttpCache, key: string): Promise<Response | undefined> {
  try {
    return await cache.match(key);
  } catch (error) {
    warnCacheFailure("match", error);
    return undefined;
  }
}

/**
 * Only 2xx responses are stored, and a failed write is logged then ignored: the
 * cache is an optimisation, so neither branch may change the response the
 * client is about to receive.
 */
async function putSafely(cache: HttpCache, key: string, response: Response): Promise<void> {
  if (response.status < 200 || response.status > 299) {
    return;
  }

  try {
    await cache.put(key, response);
  } catch (error) {
    warnCacheFailure("put", error);
  }
}

/** Never log the key: a search query is user input, and the operation is enough. */
function warnCacheFailure(operation: string, error: unknown): void {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : "unknown error";
  console.error(`[cache] ${operation} failed; answering uncached -> ${detail}`);
}
