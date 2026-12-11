/**
 * body-parser's own failures are the only 4xx we can attribute to the caller.
 *
 * A status alone is not evidence: a driver or an upstream HTTP client can
 * attach one, and treating that as a body error would both mislead the client
 * and skip the log line the 500 path writes. `type` is body-parser's marker.
 */
const BODY_PARSER_TYPES = new Set([
  "entity.parse.failed",
  "entity.too.large",
  "entity.verify.failed",
  "encoding.unsupported",
  "charset.unsupported",
  "request.aborted",
  "request.size.invalid",
  "parameters.too.many",
]);

export function isBodyParserError(error: unknown): error is { status: number } {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const { status, type } = error as { status?: unknown; type?: unknown };

  return (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    typeof type === "string" &&
    BODY_PARSER_TYPES.has(type)
  );
}
