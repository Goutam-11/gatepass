import type { EventDto } from "../../api/types";

/**
 * The cities the catalogue actually has, in the order they first appear.
 * Case-insensitive distinct; the first spelling wins, because that is the one
 * the DTO carried. Blank cities are dropped rather than invented.
 */
export function catalogueCities(events: readonly EventDto[]): string[] {
  const seen = new Set<string>();
  const cities: string[] = [];

  for (const event of events) {
    // The contract says string; an older Worker during the rollover may still
    // omit it, and an absent city is simply "no city", never a crash.
    const city = typeof event.city === "string" ? event.city.trim() : "";
    if (city === "") {
      continue;
    }

    const key = city.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    cities.push(city);
  }

  return cities;
}

/** The catalogue's spelling of the detected city, or null when it has no events. */
export function cityWithEvents(
  cities: readonly string[],
  detectedCity: string | null,
): string | null {
  if (detectedCity === null) {
    return null;
  }

  const wanted = detectedCity.trim().toLowerCase();
  if (wanted === "") {
    return null;
  }

  return cities.find((city) => city.toLowerCase() === wanted) ?? null;
}

/** Detected city first when it has events, then the rest in catalogue order. */
export function withDetectedFirst(
  cities: readonly string[],
  detectedCity: string | null,
): string[] {
  const match = cityWithEvents(cities, detectedCity);
  if (match === null) {
    return [...cities];
  }

  return [match, ...cities.filter((city) => city !== match)];
}
