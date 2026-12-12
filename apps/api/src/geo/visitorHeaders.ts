/**
 * D33, as the Worker sees it. `GET /api/geo` reads `cf-ipcity` / `cf-region`
 * from the request headers, which Cloudflare only sends when the zone has "Add
 * visitor location headers" enabled. On `*.workers.dev` there is no zone — but
 * the Worker still sees `request.cf`, and the `node:http` bridge flattens the
 * request to a header map before Express reads it. So the Worker forwards the
 * two fields itself, and the managed transform stops being a requirement.
 *
 * The rule is deliberately pure: this function decides *which headers to add*,
 * and the Worker clones the request and adds them. Two invariants:
 *
 *   - Nothing is invented. A `cf` that is absent, or a field that is missing,
 *     blank or whitespace-only, contributes no header at all — never "".
 *   - Nothing already sent is overwritten. A header Cloudflare did send stays
 *     authoritative, in whatever casing it arrived.
 */

const CITY_HEADER = "cf-ipcity";
const REGION_HEADER = "cf-region";

/**
 * `cf` arrives as whatever the runtime put on the request. workers-types types
 * `Request.cf` as the union of the inbound properties and the outbound
 * `RequestInit` overrides, but at a `fetch` entry point it is always the
 * inbound shape — `IncomingRequestCfProperties` — so that is what is read.
 */
export function visitorHeaders(cf: unknown, existing: Headers): Record<string, string> {
  const props = (cf ?? {}) as Partial<IncomingRequestCfProperties>;
  const additions: Record<string, string> = {};

  add(additions, existing, CITY_HEADER, props.city);
  add(additions, existing, REGION_HEADER, props.region);

  return additions;
}

function add(
  additions: Record<string, string>,
  existing: Headers,
  name: string,
  value: string | undefined,
): void {
  const text = value?.trim() ?? "";

  if (text.length > 0 && !existing.has(name)) {
    additions[name] = text;
  }
}
