/**
 * Time is injected everywhere so "has the event started?" and "when was this
 * booked?" are testable without freezing the process clock.
 */
export type Clock = {
  now(): Date;
};

export const systemClock: Clock = {
  now: () => new Date(),
};

/** A clock frozen at an instant; the returned object hands out copies so callers cannot mutate it. */
export function fixedClock(iso: string): Clock {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`fixedClock received an invalid instant: ${iso}`);
  }
  return { now: () => new Date(instant.getTime()) };
}
