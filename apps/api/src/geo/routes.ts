import { Router } from "express";

/**
 * `GET /api/geo` — where the request came from, as far as Cloudflare knows.
 *
 * Cloudflare attaches `CF-IPCountry` to every request by default, but
 * `CF-IPCity` and `CF-Region` only when the zone has "Add visitor location
 * headers" enabled. Their absence is therefore ordinary traffic: the answer is
 * `null`, never an error, so the dashboard can fall back to asking.
 *
 * Read from `req.headers`, not from `req.cf`: the Worker serves Express through
 * the `node:http` bridge, and the bridge hands the handler the plain header
 * map — a Cloudflare-only property is not guaranteed to survive it.
 */

/** The three location fields the wire can carry. */
export type VisitorGeo = {
  city: string | null;
  region: string | null;
  country: string | null;
};

/** Cloudflare's own names; `req.header()` matches them case-insensitively. */
const CITY_HEADER = "cf-ipcity";
const REGION_HEADER = "cf-region";
const COUNTRY_HEADER = "cf-ipcountry";

/**
 * Deliberately stateless and dependency-free: this route needs no database, no
 * session and no clock, so it answers even when the rest of the API cannot.
 */
export function geoRouter(): Router {
  const router = Router();

  router.get("/geo", (req, res) => {
    // One visitor's location is not another's: a shared cache must not serve it,
    // and a minute of private caching absorbs a page load's repeated calls.
    res.set("Cache-Control", "private, max-age=60");

    // Only these three fields leave the Worker. No IP header is read, logged or
    // echoed, so there is nothing here to leak an address.
    res.json({
      city: headerText(req.header(CITY_HEADER)),
      region: headerText(req.header(REGION_HEADER)),
      country: headerText(req.header(COUNTRY_HEADER)),
    } satisfies VisitorGeo);
  });

  return router;
}

/**
 * An absent or blank header is `null`: "not known", not "". `req.header` is the
 * accessor the rate limiter already reads `cf-connecting-ip` with, so the two
 * places that trust a Cloudflare header trust it the same way.
 */
function headerText(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
