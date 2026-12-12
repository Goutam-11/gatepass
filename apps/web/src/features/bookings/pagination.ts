/**
 * D28's reader: `page` is 1-based, `pageSize` defaults to 12 and stops at 48.
 * A URL is user input, so both readers clamp instead of throwing — the API
 * clamps identically, which is why the values can be trusted after the read.
 */
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;
export const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

export function readPage(raw: string | null): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

export function readPageSize(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_PAGE_SIZE;
  }

  return parsed > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : parsed;
}
