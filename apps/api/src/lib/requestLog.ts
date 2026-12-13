import type { NextFunction, Request, Response } from "express";

/**
 * One line per request, in a fixed shape.
 *
 * The shape is the point: nothing here is spread from the request, so a body, an
 * `Authorization` header or an email cannot reach the log by accident. The actor
 * is an id and a role, never the address; the route is the pattern
 * (`/api/events/:id/book`), never the path, so 50,000 event ids do not fragment
 * every query you might run against these lines later.
 *
 * `ray` is Cloudflare's own `cf-ray`: it is already on every request, it appears
 * in the dashboard, and it is what a support reply can ask the user for. That is
 * cheaper and more useful than minting a request id nobody else knows.
 */
export type RequestLogFields = {
  ts: string;
  ray: string | null;
  method: string;
  route: string;
  status: number;
  ms: number;
  /** Domain code when the request was refused; absent on success. */
  code?: string;
  /** Verified actor, id and role only. */
  actor?: string;
  role?: string;
};

export type RequestLogOptions = {
  /**
   * Fraction of successful GETs that are logged. Everything else — every write,
   * every 4xx, every 5xx, every GET slower than `slowMs` — is always logged, so
   * sampling can only ever thin out the boring lines.
   */
  sampleRate?: number;
  /** A successful GET slower than this is logged regardless of sampling. */
  slowMs?: number;
  /** Test seams. */
  random?: () => number;
  now?: () => number;
  write?: (line: string, level: "info" | "error") => void;
};

const defaultWrite = (line: string, level: "info" | "error"): void => {
  if (level === "error") {
    console.error(line);
    return;
  }
  console.log(line);
};

/**
 * Resolves the route the request actually matched, or a stable placeholder for
 * one that matched nothing. `req.route` is populated by the time the response
 * finishes for any handled route; the 404 handler and a body-parser rejection
 * never reach one, and both are exactly the cases worth seeing.
 */
function routeOf(req: Request): string {
  const pattern = (req as Request & { route?: { path?: string } }).route?.path;
  if (typeof pattern === "string" && pattern.length > 0) {
    // `baseUrl` is empty once an error has unwound out of the router — which is
    // precisely when a line matters — so fall back to the mount recorded on the
    // request at mount time (see `mountRouter` in app.ts).
    const base = req.baseUrl !== "" ? req.baseUrl : (req.mountPath ?? "");
    return `${base}${pattern}`.replace(/\/$/, "") || "/";
  }
  return "unmatched";
}

export function createRequestLogger(options: RequestLogOptions = {}) {
  const sampleRate = Math.min(Math.max(options.sampleRate ?? 1, 0), 1);
  const slowMs = options.slowMs ?? 500;
  const random = options.random ?? Math.random;
  const now = options.now ?? ((): number => Date.now());
  const write = options.write ?? defaultWrite;

  return function requestLogger(req: Request, res: Response, next: NextFunction): void {
    const started = now();

    // Express restores `baseUrl` and `route` once the router returns, and the
    // `finish` event fires after that — so by then the mount prefix is gone and
    // `/login` is all that is left of `/api/auth/login`. Snapshot the match the
    // first time headers are written, which happens inside the handler while the
    // router's state is still on the request.
    let matched: string | null = null;
    const recordMatch = (): void => {
      if (matched !== null) return;
      const route = routeOf(req);
      if (route !== "unmatched") matched = route;
    };
    const end = res.end;
    if (typeof end === "function") {
      // `res.end` rather than `res.writeHead`: Express's `res.send` lets Node
      // flush the headers itself, so `writeHead` is never called for a JSON body.
      res.end = function patchedEnd(
        this: Response,
        ...args: Parameters<typeof end>
      ): ReturnType<typeof end> {
        recordMatch();
        return end.apply(this, args);
      } as typeof res.end;
    }

    res.on("finish", () => {
      try {
        const status = res.statusCode;
        const ms = Math.max(now() - started, 0);

        // Thin out only the uneventful reads; a slow one still gets a line.
        const uneventful = req.method === "GET" && status < 400 && ms < slowMs;
        if (uneventful && random() >= sampleRate) {
          return;
        }

        recordMatch();
        const fields: RequestLogFields = {
          ts: new Date().toISOString(),
          ray: req.get("cf-ray") ?? null,
          method: req.method,
          route: matched ?? routeOf(req),
          status,
          ms,
        };

        const code = res.locals.errorCode;
        if (typeof code === "string") {
          fields.code = code;
        }

        const actor = req.user;
        if (actor !== undefined) {
          fields.actor = actor.id;
          fields.role = actor.role;
        }

        write(JSON.stringify(fields), status >= 500 ? "error" : "info");
      } catch {
        // A logger that can break a response is worse than no logger. The
        // request has already been answered by the time this runs.
      }
    });

    next();
  };
}
