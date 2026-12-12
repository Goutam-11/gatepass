import type { BookingWithEvent, Category } from "../../api/types";
import { formatIST, formatShortDate, isStarted } from "../../lib/format";

/**
 * The calendar's arithmetic, and nothing else. `lib/format.ts` owns every
 * *rendering* of an instant; this module only needs the same zone's calendar
 * keys — which day an instant falls on, which month the grid covers — so a chip
 * can never land in a cell the rest of the app would print a different date in.
 * Asia/Kolkata is a fixed UTC+5:30 with no DST, but it is named, not assumed.
 */
const TIME_ZONE = "Asia/Kolkata";

/** Monday-first, the way the prototype reads. */
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** A month on the calendar; `month` is 0-based, exactly like `Date`. */
export type Month = { year: number; month: number };

export type CalendarCell = {
  /** `2027-03-02` in IST — the cell's identity and the chips' grouping key. */
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
};

const istDay = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const monthName = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

const longDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
});

const pad = (value: number): string => String(value).padStart(2, "0");

type DayParts = { year: number; month: number; day: number };

/** The IST calendar date an instant lands on, or null when it is not a date. */
function partsOf(iso: string): DayParts | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }

  const parts = istDay.formatToParts(instant);
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value);

  const year = read("year");
  const month = read("month");
  const day = read("day");

  return Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)
    ? { year, month, day }
    : null;
}

/** `2099-02-14` — the IST day an instant belongs to, as a sortable key. */
export function dayKey(iso: string): string | null {
  const parts = partsOf(iso);
  return parts === null ? null : `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** The day key for "today" in IST. */
export function todayKey(now: Date = new Date()): string {
  return dayKey(now.toISOString()) ?? "";
}

/** The month an instant falls in, in IST. */
export function monthOf(iso: string): Month | null {
  const parts = partsOf(iso);
  return parts === null ? null : { year: parts.year, month: parts.month - 1 };
}

/** The month "today" falls in, in IST. */
export function todayMonth(now: Date = new Date()): Month {
  return monthOf(now.toISOString()) ?? { year: 1970, month: 0 };
}

/** `14 February` — the day a busy-cell count names, spelled out for its label. */
export function longDayLabel(iso: string): string {
  return longDay.format(new Date(iso));
}

/** `March 2027` — the month switcher's label. */
export function monthLabel(month: Month): string {
  return monthName.format(new Date(Date.UTC(month.year, month.month, 1)));
}

/** Month arithmetic that rolls across years in both directions. */
export function addMonths(month: Month, delta: number): Month {
  const total = month.year * 12 + month.month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

/**
 * The grid for a month: Monday-first, the leading and trailing days of the
 * neighbouring months muted but present, and every cell keyed by its IST date.
 */
export function buildMonthGrid(month: Month, today: string): CalendarCell[] {
  const first = new Date(Date.UTC(month.year, month.month, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const daysInPrevious = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();

  const previous = new Date(Date.UTC(month.year, month.month - 1, 1));
  const next = new Date(Date.UTC(month.year, month.month + 1, 1));
  const cells: CalendarCell[] = [];

  const push = (year: number, monthIndex: number, day: number, inMonth: boolean): void => {
    const key = `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
    cells.push({ key, day, inMonth, isToday: key === today });
  };

  for (let offset = leading - 1; offset >= 0; offset -= 1) {
    push(previous.getUTCFullYear(), previous.getUTCMonth(), daysInPrevious - offset, false);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    push(month.year, month.month, day, true);
  }

  const trailing = (7 - (cells.length % 7)) % 7;
  for (let day = 1; day <= trailing; day += 1) {
    push(next.getUTCFullYear(), next.getUTCMonth(), day, false);
  }

  return cells;
}

function byStart(left: BookingWithEvent, right: BookingWithEvent): number {
  const leftStart = left.event?.startsAt ?? "";
  const rightStart = right.event?.startsAt ?? "";
  return leftStart.localeCompare(rightStart) || left.id.localeCompare(right.id);
}

/**
 * A month cell shows at most two chips. A third would push the week's row to
 * ~200px and make the month ragged; the rest are counted in a `+N more` line,
 * never silently dropped.
 */
export const MAX_CHIPS_PER_DAY = 2;

/** One bucket per IST day, each in start order, for chips and their day cell. */
export function bookingsByDay(bookings: BookingWithEvent[]): Map<string, BookingWithEvent[]> {
  const byDay = new Map<string, BookingWithEvent[]>();

  for (const booking of bookings) {
    const startsAt = booking.event?.startsAt;
    const key = startsAt === undefined ? null : dayKey(startsAt);
    if (key === null) {
      continue;
    }

    const bucket = byDay.get(key);
    if (bucket === undefined) {
      byDay.set(key, [booking]);
    } else {
      bucket.push(booking);
    }
  }

  for (const bucket of byDay.values()) {
    bucket.sort(byStart);
  }

  return byDay;
}

/** The bookings whose IST start falls in `month`, earliest first. */
export function bookingsInMonth(
  bookings: BookingWithEvent[],
  month: Month,
): BookingWithEvent[] {
  return bookings
    .filter((booking) => {
      const startsAt = booking.event?.startsAt;
      if (startsAt === undefined) {
        return false;
      }

      const bookingMonth = monthOf(startsAt);
      return (
        bookingMonth !== null &&
        bookingMonth.year === month.year &&
        bookingMonth.month === month.month
      );
    })
    .sort(byStart);
}

/**
 * The month the page opens on: the earliest booking on the page, so a season
 * that starts next month is not hidden behind an empty current month. An
 * eventless booking has no date to sort by and is skipped; the fallback is
 * the current month.
 */
export function earliestMonth(bookings: BookingWithEvent[]): Month | null {
  let earliest: { at: string; month: Month } | null = null;

  for (const booking of bookings) {
    const startsAt = booking.event?.startsAt;
    if (startsAt === undefined || Number.isNaN(Date.parse(startsAt))) {
      continue;
    }

    const month = monthOf(startsAt);
    if (month === null) {
      continue;
    }

    if (earliest === null || startsAt < earliest.at) {
      earliest = { at: startsAt, month };
    }
  }

  return earliest?.month ?? null;
}

export const STATUS_FILTERS = ["all", "confirmed", "cancelled"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All bookings",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

/** The status filter is a view, never a second query. */
export function matchesStatus(booking: BookingWithEvent, filter: StatusFilter): boolean {
  return filter === "all" || booking.status === filter;
}

/**
 * The soonest confirmed booking that has not started yet, across the page on
 * screen. "Today" is the moment the panel renders: a booking that started an
 * hour ago is not next up.
 */
export function nextUp(bookings: BookingWithEvent[], now: Date = new Date()): BookingWithEvent | null {
  let soonest: BookingWithEvent | null = null;

  for (const booking of bookings) {
    const event = booking.event;
    if (booking.status !== "confirmed" || event === undefined) {
      continue;
    }

    if (isStarted(event.startsAt, now)) {
      continue;
    }

    if (soonest === null || (soonest.event?.startsAt ?? "") > event.startsAt) {
      soonest = booking;
    }
  }

  return soonest;
}

/** The palette's own order, so a legend never reshuffles between months. */
export const CATEGORY_ORDER: readonly Category[] = [
  "concert",
  "conference",
  "sports",
  "theatre",
  "other",
];

const CATEGORY_DOTS: Record<Category, string> = {
  concert: "dot dot-concert",
  conference: "dot dot-conference",
  sports: "dot dot-sports",
  theatre: "dot dot-theatre",
  other: "dot dot-other",
};

export function dotClass(category: Category): string {
  return CATEGORY_DOTS[category];
}

/** Only the categories the given bookings actually carry, in palette order. */
export function categoriesIn(bookings: BookingWithEvent[]): Category[] {
  const present = new Set<Category>();
  for (const booking of bookings) {
    if (booking.event !== undefined) {
      present.add(booking.event.category);
    }
  }

  return CATEGORY_ORDER.filter((category) => present.has(category));
}

/** `7:00 PM` — the clock half of the one rendering `formatIST` owns. */
export function clockOf(iso: string): string {
  return formatIST(iso).split(" · ")[1] ?? "";
}

/**
 * The chip's accessible name: `Neon Nights: Synthwave Live, 14 Feb, 7:00 PM,
 * confirmed`. The visible chip is a title and a clock; a screen reader gets the
 * full sentence, including the day and the status.
 */
export function chipName(booking: BookingWithEvent): string {
  const status = booking.status === "cancelled" ? "cancelled" : "confirmed";
  const event = booking.event;
  if (event === undefined) {
    return `${booking.eventCode}, ${status}`;
  }

  return `${event.name}, ${formatShortDate(event.startsAt)}, ${clockOf(event.startsAt)}, ${status}`;
}
