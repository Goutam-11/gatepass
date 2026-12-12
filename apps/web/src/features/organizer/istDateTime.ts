/**
 * `<input type="datetime-local">` carries no zone. Reading it with
 * `new Date(value)` would use the *browser's* zone, so the same form would
 * produce different instants on a laptop in Jaipur and one in London. The
 * field is labelled IST, India has no DST, and the offset is therefore a
 * constant that can be appended rather than inferred (D15).
 */
const IST_OFFSET = "+05:30";

/** `2027-05-01T19:00` (IST) → `2027-05-01T13:30:00.000Z`. */
export function istLocalToUtc(local: string): string {
  return new Date(`${local}:00${IST_OFFSET}`).toISOString();
}

/** The inverse; not implemented yet. */
export function utcToIstLocal(_iso: string): string {
  throw new Error("utcToIstLocal is not implemented");
}
