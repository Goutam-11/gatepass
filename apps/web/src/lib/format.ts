/**
 * D14/D15 in one place: every instant on the wire is ISO-8601 UTC and every
 * instant on screen is Asia/Kolkata; every amount is integer paise and every
 * amount on screen is en-IN rupees. No component formats a date or a price on
 * its own, so a timezone or grouping bug has exactly one place to live.
 */
const TIME_ZONE = "Asia/Kolkata";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const clockTime = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const dayAndMonth = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
});

const moneyWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const moneyPaise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `14 Feb 2027 · 7:00 PM` — the one rendering used by cards, modal and bookings. */
export function formatIST(iso: string): string {
  const instant = toDate(iso);
  return `${dateTime.format(instant)} · ${clockTime.format(instant)}`;
}

/** `14 FEB` — the card eyebrow. */
export function formatISTDay(iso: string): string {
  const parts = dayAndMonth.formatToParts(toDate(iso));
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = (parts.find((part) => part.type === "month")?.value ?? "").toUpperCase();

  return `${day} ${month}`;
}

/** `12 Dec` — cancellation copy. */
export function formatShortDate(iso: string): string {
  return dayAndMonth.format(toDate(iso));
}

/** `₹1,499`, `₹1,499.50` — never `₹1499.00`, never a float. */
export function formatINR(paise: number): string {
  const formatter = paise % 100 === 0 ? moneyWhole : moneyPaise;
  return formatter.format(paise / 100);
}

/** D15's clock check for the disabled "Booking closed" state. */
export function isStarted(startsAt: string, now: Date = new Date()): boolean {
  return toDate(startsAt).getTime() <= now.getTime();
}

function toDate(iso: string): Date {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    throw new RangeError(`Not an ISO-8601 instant: ${iso}`);
  }

  return instant;
}
