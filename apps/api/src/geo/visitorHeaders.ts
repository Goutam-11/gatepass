/** Not implemented: the spec in tests/unit/visitorHeaders.test.ts comes first. */
export type VisitorCf = { city?: string; region?: string };

export function visitorHeaders(
  _cf: VisitorCf | undefined,
  _existing: Headers,
): Record<string, string> {
  throw new Error("visitorHeaders is not implemented");
}
