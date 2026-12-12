const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * A path parameter reaches Postgres as a `uuid` parameter, and a value that is
 * not one makes the driver raise instead of matching nothing. Recognising the
 * shape here keeps "no such event" a domain answer.
 */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}
