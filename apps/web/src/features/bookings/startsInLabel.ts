const DAY_MS = 86_400_000;

/**
 * §7.3's nicety: how soon an upcoming booking starts. Purely presentational —
 * the cancel decision is `isStarted`, never this label — and silent beyond a
 * month, because "Starts in 4,382 days" is noise.
 */
export function startsInLabel(startsAt: string, now: Date = new Date()): string | null {
  const remaining = new Date(startsAt).getTime() - now.getTime();
  if (remaining <= 0) {
    return null;
  }

  if (remaining < 3_600_000) {
    return "Starts in under an hour";
  }

  if (remaining < DAY_MS) {
    return "Starts in less than a day";
  }

  const days = Math.ceil(remaining / DAY_MS);
  if (days > 30) {
    return null;
  }

  return days === 1 ? "Starts in 1 day" : `Starts in ${days} days`;
}
