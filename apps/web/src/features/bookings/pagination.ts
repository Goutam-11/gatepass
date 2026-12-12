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

/** `Showing 25–48 of 60 bookings` needs both ends, and nothing when empty. */
export function pageWindow(
  page: number,
  pageSize: number,
  total: number,
): { from: number; to: number } | null {
  if (total <= 0) {
    return null;
  }

  const from = (page - 1) * pageSize + 1;
  if (from > total) {
    // A page past the end is clamped by the API, not 404ed; guard anyway.
    return { from: total, to: total };
  }

  return { from, to: Math.min(page * pageSize, total) };
}
