/**
 * D28, in one place: every list endpoint takes the same page vocabulary, so the
 * event catalogue and a user's bookings cannot disagree about what page 0 means.
 */
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;

export type PageRequest = { page: number; pageSize: number };

export type PageWindow = { skip: number; take: number };

/** Query strings arrive as text; only a run of digits is a whole, safe number. */
export function parsePageRequest(raw: unknown): PageRequest {
  const query = isRecord(raw) ? raw : {};

  return { page: requestedPage(query.page), pageSize: requestedPageSize(query.pageSize) };
}

/**
 * Count first, then clamp, then fetch. A page past the end is a redirect to the
 * last page rather than an empty screen, and an empty result set still reports
 * page 1 so the meta object is always renderable.
 */
export function clampPage(request: PageRequest, total: number): PageRequest {
  const lastPage = Math.max(1, Math.ceil(total / request.pageSize));

  return { page: Math.min(Math.max(request.page, 1), lastPage), pageSize: request.pageSize };
}

export function pageWindow({ page, pageSize }: PageRequest): PageWindow {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Page 0, page -2 and page "second" all mean the first page, not an error. */
function requestedPage(value: unknown): number {
  const parsed = wholeNumber(text(value));
  return parsed !== undefined && parsed >= 1 ? parsed : 1;
}

function requestedPageSize(value: unknown): number {
  const parsed = wholeNumber(text(value));

  if (parsed === undefined || parsed < 1) {
    return DEFAULT_PAGE_SIZE;
  }

  return Math.min(parsed, MAX_PAGE_SIZE);
}

function wholeNumber(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value)) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
