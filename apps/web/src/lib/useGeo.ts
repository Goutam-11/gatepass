import { useEffect, useState } from "react";

export type Geo = { city: string | null };

/**
 * The city Cloudflare already knows, asked for once. This is deliberately not
 * `navigator.geolocation`: there is no permission prompt, no throw and no
 * loading state — the shell renders immediately with no city, and the chip
 * says "All times IST" until (and unless) a city arrives. Every failure — a
 * 500, an offline network, a body without a city — is the same answer: null.
 */
export function useGeo(): Geo {
  const [city, setCity] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function detect(): Promise<void> {
      try {
        const response = await fetch("/api/geo", {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) {
          return;
        }

        const next = cityOf(await response.json());
        if (active && next !== null) {
          setCity(next);
        }
      } catch {
        // Offline, blocked or malformed: no city, no error UI, no retry.
      }
    }

    void detect();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return { city };
}

/** `{ city: "Jaipur" }` → "Jaipur"; anything else → null. */
function cityOf(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }

  const raw = (body as { city?: unknown }).city;
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
}
